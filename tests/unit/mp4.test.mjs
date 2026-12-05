import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/mp4Muxer';export * from './src/mp4Encoding';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {muxMp4,findAvcConfig,encodeAacPcm}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const sample=(timestamp,duration,keyframe=true,data=[1,2,3])=>({timestamp,duration,keyframe,data:Uint8Array.from(data)});
const options=()=>({width:320,height:180,avc:Uint8Array.of(1,66,224,31,255),video:[sample(0,1/30),sample(1/30,1/30,false),sample(2/30,1/30)]});
function boxes(bytes,start=0,end=bytes.length){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=[];
 while(start<end){const size=dv.getUint32(start),name=String.fromCharCode(...bytes.subarray(start+4,start+8));assert.ok(size>=8&&start+size<=end);out.push({name,start,end:start+size});start+=size}
 return out;
}
test('MP4 fast-start metadata and sample offsets resolve to actual media data',async()=>{
 const o=options();o.audio={samples:[sample(0,1024/48000,true,[8,9]),sample(1024/48000,1024/48000,true,[10,11])],config:Uint8Array.of(0x11,0x90),rate:48000,channels:2};
 const blob=muxMp4(o),data=new Uint8Array(await blob.arrayBuffer()),dv=new DataView(data.buffer);
 const top=boxes(data);assert.deepEqual(top.map(b=>b.name),['ftyp','moov','mdat']);
 const moov=top[1],mdat=top[2];
 const children=b=>boxes(data,b.start+8,b.end),child=(b,n)=>children(b).find(x=>x.name===n);
 const tracks=children(moov).filter(b=>b.name==='trak');assert.equal(tracks.length,2);
 const mvhd=child(moov,'mvhd');assert.equal(dv.getUint32(mvhd.start+20),1000);assert.equal(dv.getUint32(mvhd.start+24),100);
 const tables=tracks.map(t=>child(child(child(t,'mdia'),'minf'),'stbl'));
 const offsets=tables.map(t=>dv.getUint32(child(t,'stco').start+16));
 assert.deepEqual(offsets,[mdat.start+8,mdat.start+17]);
 assert.deepEqual([...data.subarray(offsets[1],offsets[1]+4)],[8,9,10,11]);
 const sync=child(tables[0],'stss');assert.equal(dv.getUint32(sync.start+12),2);assert.equal(dv.getUint32(sync.start+20),3);
 const timing=child(tables[0],'stts');assert.equal(dv.getUint32(timing.start+12),1);assert.equal(dv.getUint32(timing.start+16),3);assert.equal(dv.getUint32(timing.start+20),3000);
});
test('invalid, reordered and missing-keyframe AVC samples fail instead of yielding a corrupt file',()=>{
 const o=options();assert.throws(()=>muxMp4({...o,video:[o.video[0],o.video[2],o.video[1]]}),/increasing/);
 assert.throws(()=>muxMp4({...o,video:[sample(0,.04,false)]}),/initial keyframe/);
 assert.throws(()=>muxMp4({...o,avc:Uint8Array.of(0)}),/AVC configuration/);
});
test('capability probing respects dimensions and frame-rate constraints',async()=>{
 const seen=[],VE={isConfigSupported:async c=>{seen.push(c);return {supported:true}}};
 const config=await findAvcConfig(VE,1920,1080,60,8000000);
 assert.equal(config.codec,'avc1.42E02A');assert.equal(config.avc.format,'avc');assert.equal(seen.length,1);
 await assert.rejects(()=>findAvcConfig(VE,1279,720,30,1000000),/even/);
 await assert.rejects(()=>findAvcConfig({isConfigSupported:async()=>({supported:false})},320,180,30,1000000),/unavailable/);
});
test('AAC uses zero-based trimmed PCM timestamps and actual decoder metadata',async()=>{
 const input=[];let closed=0;
 class AE{static async isConfigSupported(){return {supported:true}};constructor({output}){this.output=output;this.encodeQueueSize=0}configure(){}encode(d){input.push(d.timestamp);this.output({timestamp:d.timestamp,duration:21333,byteLength:2,copyTo:b=>b.set([1,2])},{decoderConfig:{description:Uint8Array.of(0x11,0x90)}})}async flush(){}close(){}}
 class AD{constructor(init){Object.assign(this,init)}close(){closed++}}
 const pcm={sampleRate:48000,numberOfChannels:2,length:96000,getChannelData:()=>new Float32Array(96000)};
 const out=await encodeAacPcm(pcm,1,1.04,{aborted:false},AE,AD);
 assert.deepEqual(input,[0,21333]);assert.equal(closed,2);assert.equal(out.samples.length,2);assert.deepEqual([...out.config],[0x11,0x90]);
});
