/** Minimal ISO BMFF writer for AVC (no reordered frames) and optional AAC-LC.
 * Samples remain Blob parts; the full compressed payload is not copied into a
 * second contiguous JS buffer. 32-bit box sizes/offsets are deliberately bounded.
 */
export type Mp4Sample={data:Uint8Array;timestamp:number;duration:number;keyframe:boolean};
type Track={samples:Mp4Sample[];description:Uint8Array;timescale:number;audio?:{rate:number;channels:number};width?:number;height?:number};
const bytes=(...v:number[])=>Uint8Array.of(...v);
const ascii=(s:string)=>new TextEncoder().encode(s);
const u16=(n:number)=>bytes(n>>>8,n);
const u24=(n:number)=>bytes(n>>>16,n>>>8,n);
const u32=(n:number)=>{if(!Number.isSafeInteger(n)||n<0||n>0xffffffff)throw new Error('MP4 exceeds 32-bit container limit');return bytes(n>>>24,n>>>16,n>>>8,n)};
const concat=(p:Uint8Array[])=>{const r=new Uint8Array(p.reduce((s,a)=>s+a.length,0));let at=0;for(const a of p){r.set(a,at);at+=a.length}return r};
const join=(...p:Uint8Array[])=>concat(p);
const zero=(n:number)=>new Uint8Array(n);
const box=(name:string,...parts:Uint8Array[])=>join(u32(8+parts.reduce((n,p)=>n+p.length,0)),ascii(name),...parts);
const full=(name:string,flags:number,...parts:Uint8Array[])=>box(name,bytes(0),u24(flags),...parts);
const matrix=join(u32(0x10000),u32(0),u32(0),u32(0),u32(0x10000),u32(0),u32(0),u32(0),u32(0x40000000));
const lang=u16(0x55c4); // und
const movieScale=1000;
export function decoderDescription(value:unknown):Uint8Array|undefined{
 if(value instanceof ArrayBuffer)return new Uint8Array(value).slice();
 if(ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength).slice();
 return undefined;
}
function descriptor(tag:number,payload:Uint8Array){
 let n=payload.length;const lengths=[n&127];while((n=Math.floor(n/128))>0)lengths.unshift((n&127)|128);
 return join(bytes(tag,...lengths),payload);
}
function sampleEntry(t:Track){
 const base=join(zero(6),u16(1));
 if(t.audio){
  const config=descriptor(5,t.description);
  const decoder=descriptor(4,join(bytes(0x40,0x15),u24(0),u32(0),u32(0),config));
  const es=descriptor(3,join(u16(1),bytes(0),decoder,descriptor(6,bytes(2))));
  return box('mp4a',base,zero(8),u16(t.audio.channels),u16(16),zero(4),u32(t.audio.rate*65536),full('esds',0,es));
 }
 const compressor=zero(32);
 return box('avc1',base,zero(16),u16(t.width!),u16(t.height!),u32(0x480000),u32(0x480000),u32(0),u16(1),compressor,u16(24),u16(0xffff),box('avcC',t.description));
}
function durations(t:Track){
 const tick=(s:number)=>Math.round(s*t.timescale);
 return t.samples.map((s,i)=>Math.max(1,i+1<t.samples.length?tick(t.samples[i+1].timestamp)-tick(s.timestamp):tick(s.duration)));
}
function timeTable(d:number[]){
 const runs:{count:number;delta:number}[]=[];
 for(const delta of d){const last=runs[runs.length-1];if(last?.delta===delta)last.count++;else runs.push({count:1,delta})}
 return full('stts',0,u32(runs.length),concat(runs.map(r=>join(u32(r.count),u32(r.delta)))));
}
function duration(t:Track){return durations(t).reduce((s,v)=>s+v,0)}
function movieDuration(t:Track){return Math.ceil(duration(t)*movieScale/t.timescale)}
function trackBox(t:Track,id:number,offset:number){
 const d=durations(t),total=d.reduce((s,v)=>s+v,0),audio=!!t.audio;
 const tkhd=full('tkhd',7,zero(8),u32(id),u32(0),u32(movieDuration(t)),zero(8),u16(0),u16(0),u16(audio?0x100:0),u16(0),matrix,u32((t.width||0)*65536),u32((t.height||0)*65536));
 const mdhd=full('mdhd',0,zero(8),u32(t.timescale),u32(total),lang,u16(0));
 const hdlr=full('hdlr',0,u32(0),ascii(audio?'soun':'vide'),zero(12),ascii(audio?'SoundHandler\0':'VideoHandler\0'));
 const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
 const sync=t.samples.map((s,i)=>s.keyframe?i+1:0).filter(Boolean);
 const stbl=box('stbl',full('stsd',0,u32(1),sampleEntry(t)),timeTable(d),
  full('stsc',0,u32(1),u32(1),u32(t.samples.length),u32(1)),
  full('stsz',0,u32(0),u32(t.samples.length),concat(t.samples.map(s=>u32(s.data.byteLength)))),
  full('stco',0,u32(1),u32(offset)),
  ...(!audio?[full('stss',0,u32(sync.length),concat(sync.map(u32)))]:[]));
 return box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',audio?full('smhd',0,zero(4)):full('vmhd',1,zero(8)),dinf,stbl)));
}
function validate(t:Track){
 if(!t.samples.length||!t.description.length)throw new Error('MP4 track has no samples or decoder configuration');
 if(!t.audio&&(t.description[0]!==1||!t.samples[0].keyframe))throw new Error('MP4 requires AVC configuration and an initial keyframe');
 if(Math.abs(t.samples[0].timestamp)>1/t.timescale)throw new Error('MP4 track does not start at zero');
 let last=-1;
 for(const s of t.samples){
  if(!Number.isFinite(s.timestamp)||!Number.isFinite(s.duration)||s.duration<=0||s.timestamp<=last||!s.data.length)throw new Error('MP4 requires strictly increasing non-reordered sample timestamps');
  last=s.timestamp;
 }
}
export function muxMp4(opts:{width:number;height:number;video:Mp4Sample[];avc:Uint8Array;audio?:{samples:Mp4Sample[];config:Uint8Array;rate:number;channels:number}}):Blob{
 if(!Number.isInteger(opts.width)||!Number.isInteger(opts.height)||opts.width<=0||opts.height<=0||opts.width>65535||opts.height>65535)throw new Error('Invalid MP4 dimensions');
 const tracks:Track[]=[{samples:opts.video,description:opts.avc,timescale:90000,width:opts.width,height:opts.height}];
 if(opts.audio)tracks.push({samples:opts.audio.samples,description:opts.audio.config,timescale:opts.audio.rate,audio:{rate:opts.audio.rate,channels:opts.audio.channels}});
 for(const t of tracks)validate(t);
 const ftyp=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'));
 const mvhd=full('mvhd',0,zero(8),u32(movieScale),u32(Math.max(...tracks.map(movieDuration))),u32(0x10000),u16(0x100),zero(10),matrix,zero(24),u32(tracks.length+1));
 const makeMoov=(offsets:number[])=>box('moov',mvhd,...tracks.map((t,i)=>trackBox(t,i+1,offsets[i])));
 const initial=makeMoov(tracks.map(()=>0));let offset=ftyp.length+initial.length+8;
 const offsets=tracks.map(t=>{const start=offset;offset+=t.samples.reduce((n,s)=>n+s.data.length,0);return start});
 const payload=offset-ftyp.length-initial.length-8;const mdat=join(u32(payload+8),ascii('mdat'));
 if(offset>0xffffffff)throw new Error('MP4 exceeds 4 GiB limit');
 const moov=makeMoov(offsets);
 const parts=[ftyp,moov,mdat,...tracks.flatMap(t=>t.samples.map(s=>s.data))];
 return new Blob(parts as unknown as BlobPart[],{type:'video/mp4'});
}
