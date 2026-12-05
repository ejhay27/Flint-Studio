import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/beatDetection.ts'],bundle:true,format:'esm',write:false});
const {detectBeatHits,normalizeBeatOptions}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
function pcm(events,seconds=4,opposite=false){
 const sampleRate=16000,length=seconds*sampleRate,a=new Float32Array(length);
 for(const [time,hz] of events){for(let i=0;i<Math.round(.085*sampleRate);i++){
  const n=Math.round(time*sampleRate)+i;if(n>=length)break;
  const envelope=Math.min(1,i/(sampleRate*.006))*Math.max(0,1-i/(sampleRate*.085));
  a[n]+=.65*envelope*Math.sin(2*Math.PI*hz*i/sampleRate);
 }}
 const channels=opposite?[a,Float32Array.from(a,x=>-x)]:[a];
 return {sampleRate,length,numberOfChannels:channels.length,getChannelData:i=>channels[i]};
}
const near=(hits,time,kind)=>hits.some(h=>h.kind===kind&&Math.abs(h.time-time)<.05);
test('bass-only and non-bass impact detection are independent',()=>{
 const source=pcm([[.5,65],[1.4,1000],[2.4,65]]);
 const bass=detectBeatHits(source,{mode:'bass'}).hits,impact=detectBeatHits(source,{mode:'impact'}).hits;
 assert.equal(bass.length,2);assert.ok(near(bass,.5,'bass'));assert.ok(near(bass,2.4,'bass'));
 assert.equal(impact.length,1);assert.ok(near(impact,1.4,'impact'));
});
test('combined mode merges simultaneous hits without inventing periodic beats',()=>{
 const result=detectBeatHits(pcm([[.5,65],[.5,1000],[1.37,1000],[2.73,65]]));
 assert.equal(result.hits.length,3);
 assert.ok(near(result.hits,.5,'both'));assert.ok(near(result.hits,1.37,'impact'));assert.ok(near(result.hits,2.73,'bass'));
 assert.equal(result.bpm,0);
});
test('silence and opposite-phase stereo are handled without false tempo',()=>{
 assert.deepEqual(detectBeatHits(pcm([])),{hits:[],bpm:0});
 const result=detectBeatHits(pcm([[.5,65],[1,65],[1.5,65],[2,65]],4,true));
 assert.equal(result.hits.length,4);assert.ok(Math.abs(result.bpm-120)<3);
});
test('settings remain bounded',()=>{
 assert.deepEqual(normalizeBeatOptions({mode:'invalid',sensitivity:5,minGapMs:1}),{mode:'combined',sensitivity:1,minGapMs:60});
});
