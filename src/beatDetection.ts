/** Offline, deterministic onset detection. No tempo grid or AI inference. */
export type BeatMode='bass'|'impact'|'combined';
export type BeatHit={time:number;kind:'bass'|'impact'|'both';strength?:number};
export type BeatOptions={mode:BeatMode;sensitivity:number;minGapMs:number};
export const DEFAULT_BEAT_OPTIONS:BeatOptions={mode:'combined',sensitivity:.55,minGapMs:110};
type PCM=Pick<AudioBuffer,'sampleRate'|'length'|'numberOfChannels'|'getChannelData'>;
export function normalizeBeatOptions(input?:Partial<BeatOptions>):BeatOptions{
 const clamp=(v:number|undefined,d:number,lo:number,hi:number)=>typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d;
 return {mode:input?.mode==='bass'||input?.mode==='impact'?input.mode:'combined',sensitivity:clamp(input?.sensitivity,.55,0,1),minGapMs:clamp(input?.minGapMs,110,60,500)};
}
type Candidate={time:number;strength:number};
function onsets(energy:Float32Array,total:Float32Array,dt:number,options:BeatOptions,kind:'bass'|'impact'):Candidate[]{
 let fast=0,baseline=0,previous=0,global=0;
 for(const x of energy)global=Math.max(global,x);
 const floor=Math.max(.002,global*(.095-.07*options.sensitivity));
 const ratio=kind==='bass'?.12:.28,relative=1.8-.65*options.sensitivity;
 const hits:Candidate[]=[];let last=-Infinity;
 // Past-only adaptive baseline; transient timestamp is the first rising block,
 // not a predicted rhythmic subdivision. Hysteresis avoids sustained tones.
 let armed=true;
 for(let i=0;i<energy.length;i++){
  const x=energy[i],t=i*dt;
  fast=.45*fast+.55*x;
  const enoughBand=x>=total[i]*ratio;
  const rise=x>Math.max(floor,baseline*relative+floor*.25)&&x>previous*1.08+floor*.12;
  if(armed&&enoughBand&&rise&&t-last>=options.minGapMs/1000){
   // Measure the local transient against its band's peak, rather than tempo-grid confidence.
   let peak=x;for(let j=i+1;j<Math.min(energy.length,i+5);j++)peak=Math.max(peak,energy[j]);
   hits.push({time:t,strength:Math.min(1,peak/Math.max(1e-6,global))});last=t;armed=false;
  }
  if(fast<baseline*1.15+floor*.5||x<floor*.65)armed=true;
  baseline+=(x-baseline)*(x>baseline?.065:.16);
  previous=x;
 }
 return hits;
}
function tempo(bass:Candidate[]){
 if(bass.length<4)return 0;
 const intervals=bass.slice(1).map((x,i)=>x.time-bass[i].time).filter(x=>x>=60/190&&x<=60/55).sort((a,b)=>a-b);
 if(intervals.length<3||intervals.length<(bass.length-1)*.65)return 0;
 const middle=intervals[Math.floor(intervals.length/2)];
 if(intervals.filter(x=>Math.abs(x-middle)<=middle*.12).length<intervals.length*.75)return 0;
 return Math.round(600/middle)/10;
}
export function detectBeatHits(buffer:PCM,input?:Partial<BeatOptions>):{hits:BeatHit[];bpm:number}{
 const options=normalizeBeatOptions(input),sr=buffer.sampleRate;
 if(!Number.isFinite(sr)||sr<1000||!buffer.length||!buffer.numberOfChannels)return {hits:[],bpm:0};
 const hop=Math.max(1,Math.round(sr*.01)),dt=hop/sr,n=Math.ceil(buffer.length/hop);
 // Two independent frequency paths: low band (~30–160 Hz), and
 // twice high-passed (~220 Hz). Energy is pooled across channels, never
 // summed into mono (which could cancel opposite-phase stereo audio).
 const bass=new Float32Array(n),impact=new Float32Array(n),total=new Float32Array(n);
 const coeff=(hz:number)=>1-Math.exp(-2*Math.PI*hz/sr);
 const low=coeff(160),dc=coeff(30),high=coeff(220);
 const channels=Math.min(buffer.numberOfChannels,8);
 for(let c=0;c<channels;c++){
  const samples=buffer.getChannelData(c);let d=0,l1=0,l2=0,h1=0,h2=0;
  for(let f=0;f<n;f++){
   let b=0,h=0,t=0;const end=Math.min(samples.length,(f+1)*hop);
   for(let i=f*hop;i<end;i++){
    const x=Number.isFinite(samples[i])?samples[i]:0;
    d+=dc*(x-d);const ac=x-d;l1+=low*(ac-l1);l2+=low*(l1-l2);
    h1+=high*(x-h1);const residual=x-h1;h2+=high*(residual-h2);const hi=residual-h2;
    b+=l2*l2;h+=hi*hi;t+=x*x;
   }
   bass[f]+=b;impact[f]+=h;total[f]+=t;
  }
 }
 for(let f=0;f<n;f++){
  const divisor=Math.max(1,Math.min(hop,buffer.length-f*hop)*channels);
  bass[f]=Math.sqrt(bass[f]/divisor);impact[f]=Math.sqrt(impact[f]/divisor);total[f]=Math.sqrt(total[f]/divisor);
 }
 const b=onsets(bass,total,dt,options,'bass'),h=onsets(impact,total,dt,options,'impact');
 const tagged=[...(options.mode!=='impact'?b.map(x=>({...x,kind:'bass' as const})):[]),...(options.mode!=='bass'?h.map(x=>({...x,kind:'impact' as const})):[])].sort((a,b)=>a.time-b.time);
 const hits:BeatHit[]=[];
 // Only deduplicate nearby actual onsets. Do not synthesize missing beats.
 for(const hit of tagged){
  const last=hits[hits.length-1];
  if(last&&hit.time-last.time<options.minGapMs/1000){
   if(last.kind!==hit.kind)last.kind='both';last.strength=Math.max(last.strength??0,hit.strength);
  }else hits.push({time:hit.time,kind:hit.kind,strength:hit.strength});
 }
 return {hits,bpm:tempo(b)};
}
