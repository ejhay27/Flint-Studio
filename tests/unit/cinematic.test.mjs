import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/cinematic.ts'],bundle:true,format:'esm',write:false});const {normalizeShutter,shutterFrames,TemporalAccumulator,renderShutterFrame,normalizeDof,circleOfConfusion}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const px=(...data)=>({width:1,height:1,data:Uint8Array.from(data)});
test('shutter respects output frame rate, trim boundaries, and off mode',()=>{
 assert.deepEqual(shutterFrames(10,30,60,0,20,normalizeShutter(180,4)),[9.90625,9.96875,10.03125,10.09375]);
 assert.deepEqual(shutterFrames(0,30,30,0,20,normalizeShutter(360,4)),[0,0,.125,.375]);
 assert.deepEqual(shutterFrames(9,30,30,0,20,normalizeShutter(0,4)),[9]);
 assert.deepEqual(normalizeShutter(900,99),{shutterAngle:360,shutterSamples:8});
});
test('shutter averages light linearly and retains alpha without dark fringes',()=>{
 const a=new TemporalAccumulator(1,1);a.add(px(0,0,0,255));a.add(px(255,255,255,255));assert.deepEqual([...a.finish().data],[188,188,188,255]);
 const b=new TemporalAccumulator(1,1);b.add(px(255,0,0,255));b.add(px(0,255,0,0));assert.deepEqual([...b.finish().data],[255,0,0,128]);
});
test('subframe callbacks are sequential, cancellation and mismatched dimensions fail',async()=>{
 const seen=[];const r=await renderShutterFrame([1,2,3],async t=>{seen.push(t);return px(128,64,32,255)});assert.deepEqual(seen,[1,2,3]);assert.deepEqual([...r.data],[128,64,32,255]);
 await assert.rejects(()=>renderShutterFrame([1,2],async t=>({width:t,height:1,data:new Uint8Array(t*4)})),/Invalid temporal sample/);
 await assert.rejects(()=>renderShutterFrame([1,2],async()=>px(0,0,0,255),()=>true),/cancelled/);
});
test('focus distance and near/far blur are bounded',()=>{
 const lens=normalizeDof({focusDistance:100,focusRange:50,blurRadius:20});assert.equal(circleOfConfusion(100,lens),0);assert.equal(circleOfConfusion(75,lens),10);assert.equal(circleOfConfusion(125,lens),10);assert.equal(circleOfConfusion(200,lens),20);assert.equal(normalizeDof({blurRadius:999}).blurRadius,32);
});

test('optional temporal backend is selected and always released after success or failure',async()=>{
 let released=0,created=0;
 const factory=(w,h)=>{created++;const a=new TemporalAccumulator(w,h);return {add:f=>a.add(f),finish:()=>a.finish(),dispose:()=>{released++}}};
 const result=await renderShutterFrame([0,1],async t=>t?px(255,255,255,255):px(0,0,0,255),()=>false,factory);
 assert.deepEqual([...result.data],[188,188,188,255]);assert.equal(created,1);assert.equal(released,1);
 await assert.rejects(()=>renderShutterFrame([0,1],async t=>{if(t)throw Error('decode failed');return px(0,0,0,255)},()=>false,factory),/decode failed/);
 assert.equal(released,2);
});
