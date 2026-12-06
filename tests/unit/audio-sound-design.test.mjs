import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/audioProduction.ts'],bundle:true,format:'esm',write:false});
const {defaultRack,normalizeRack,echoTaps,saturationCurve,gateCurve,rackWarmupSeconds}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('old racks bypass all new effects by default and malformed settings stay bounded',()=>{
 const p=normalizeRack({enabled:true,delayMs:Infinity,delayFeedback:5,chorusDepth:-1,gateThreshold:-100,preDelay:500,damping:0,driveDb:99});
 assert.equal(p.delayMix,0);assert.equal(p.chorusMix,0);assert.equal(p.driveMix,0);assert.equal(p.gate,false);
 assert.equal(p.delayMs,250);assert.equal(p.delayFeedback,.7);assert.equal(p.chorusDepth,.5);assert.equal(p.gateThreshold,-75);assert.equal(p.preDelay,120);assert.equal(p.damping,1000);assert.equal(p.driveDb,24);
});
test('echo taps are finite, normalized and bypassed at zero wet mix',()=>{
 const taps=echoTaps({...defaultRack(),delayMix:.5,delayMs:500,delayFeedback:.7});
 assert.deepEqual(taps.map(x=>x.seconds),[.5,1,1.5,2]);
 assert.ok(Math.abs(taps.reduce((sum,t)=>sum+t.gain,0)-.5)<1e-12);
 assert.ok(taps.every((t,i)=>i===0||t.gain<taps[i-1].gain));
 assert.deepEqual(echoTaps(defaultRack()),[]);
 assert.equal(echoTaps({...defaultRack(),delayMix:.5,delayFeedback:0}).length,1);
});
test('saturation is finite, symmetric, monotonic and neutral at zero drive',()=>{
 const linear=saturationCurve(0,5);assert.deepEqual([...linear],[-1,-.5,0,.5,1]);
 const curve=saturationCurve(18);assert.equal(curve[0],-1);assert.equal(curve.at(-1),1);assert.equal(curve[1024],0);
 for(let i=1;i<curve.length;i++)assert.ok(curve[i]>=curve[i-1]&&Number.isFinite(curve[i]));
 assert.ok(curve[1536]>.5);
});
test('gate has bounded attenuation, opens at high level and never inverts gain',()=>{
 const curve=gateCurve(-40,40);assert.ok(Math.abs(curve[16384]-.01)<1e-7);assert.equal(curve.at(-1),1);
 for(let i=1;i<curve.length;i++)assert.ok(curve[i]>=curve[i-1]&&curve[i]<=1);
});
test('warm-up covers bounded echo and reverb history without growing indefinitely',()=>{
 assert.equal(rackWarmupSeconds(undefined),0);assert.equal(rackWarmupSeconds({...defaultRack(),enabled:false}),0);
 const warm=rackWarmupSeconds({...defaultRack(),delayMix:.5,delayMs:500,reverb:.5,decay:1.5,preDelay:120,compressor:true,release:800,chorusMix:.4});
 assert.ok(warm>=3.62&&warm<=6);
});
