import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/beatSync.ts','src/beatDetection.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {normalizeBeatSync,normalizeBeatHits,placedBeats,beatPulse,beatCutFrames,bakePulseFrames}=await load('beatSync.js');
const {detectBeatHits}=await load('beatDetection.js');
const source={start:30,duration:60,audioOffset:15,beatHits:[{time:.2,kind:'bass',strength:1},{time:.51,kind:'bass',strength:.4},{time:1,kind:'impact',strength:.8},{time:1.5,kind:'both',strength:.9},{time:2.5,kind:'bass',strength:1}]};
test('typed beats honor source trims, preserve fractional positions and filter strength',()=>{
 const hits=placedBeats(source,30);assert.equal(hits.length,3);assert.ok(Math.abs(hits[0].frame-30.3)<1e-8);
 assert.deepEqual(placedBeats(source,30,'bass',.5).map(h=>h.kind),['both']);
 assert.deepEqual(placedBeats(source,30,'impact').map(h=>h.kind),['impact','both']);
 assert.deepEqual(placedBeats(source,30,'both').map(h=>h.frame),[60]);
 assert.deepEqual(placedBeats(source,30,'both',0,100).map(h=>h.frame),[63]);
 assert.equal(placedBeats(source,30),hits);
});
test('legacy time-only markers remain usable but do not invent frequency classification',()=>{
 const src={start:0,duration:120,beats:[.1,1,2,5]};
 assert.equal(placedBeats(src,30).length,3);assert.equal(placedBeats(src,30,'bass').length,0);
});
test('envelopes respect fractional hit time, overlapping strong pulses and finite decay',()=>{
 const hits=[{frame:10.5,kind:'bass',strength:.9},{frame:12,kind:'impact',strength:.2}];
 assert.equal(beatPulse(hits,10,6),0);assert.equal(beatPulse(hits,10.5,6),1);
 assert.ok(Math.abs(beatPulse(hits,12,6,'linear',true)-.675)<1e-10);
 assert.ok(beatPulse(hits,13,6,'exponential',true)<beatPulse(hits,13,6,'linear',true));
 assert.equal(beatPulse(hits,18,6),0);
});
test('rhythmic cuts deduplicate rounded hits and enforce minimum segment size',()=>{
 const hits=[0,1,4,4.1,8,12,19,20].map(frame=>({frame,kind:'bass',strength:1}));
 assert.deepEqual(beatCutFrames(hits,0,20,3),[4,8,12]);assert.deepEqual(beatCutFrames(hits,0,20,3,2),[4,12]);
});
test('bake samples exactly the live envelope and refuses excessive key budgets',()=>{
 const conf=normalizeBeatSync({amount:.5,decay:6,weighted:true,shape:'smooth'}),hits=placedBeats(source,30);
 const points=bakePulseFrames(hits,30,60,conf);
 assert.equal(points[0].frame,30);assert.equal(points.at(-1).frame,89);
 for(const p of points)assert.equal(p.pulse,beatPulse(hits,p.frame,6,'smooth',true)*.5);
 assert.equal(bakePulseFrames(hits,30,60,conf,3),null);
});
test('normalization and real onset strength are finite and backward compatible',()=>{
 const c=normalizeBeatSync({amount:Infinity,decay:0,minStrength:2,offsetMs:-1000,filter:'other'});
 assert.equal(c.amount,.18);assert.equal(c.decay,1);assert.equal(c.minStrength,1);assert.equal(c.offsetMs,-500);assert.equal(c.filter,'all');
 assert.deepEqual(normalizeBeatHits([{time:2,kind:'bass',strength:9},{time:1,kind:'impact'},{time:NaN,kind:'both'}]),[{time:1,kind:'impact'},{time:2,kind:'bass',strength:1}]);
 const sr=16000,pcm=new Float32Array(sr*3);
 for(const [at,level] of [[.3,.25],[1.3,.8]])for(let i=0;i<1280;i++)pcm[Math.round(at*sr)+i]=level*Math.sin(2*Math.PI*65*i/sr)*Math.min(1,i/80)*(1-i/1280);
 const hits=detectBeatHits({sampleRate:sr,length:pcm.length,numberOfChannels:1,getChannelData:()=>pcm},{mode:'bass'}).hits;
 assert.equal(hits.length,2);assert.ok(hits[0].strength<hits[1].strength);assert.ok(hits.every(h=>h.strength>=0&&h.strength<=1));
});
