import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const result=await build({stdin:{contents:"export * from './src/retiming';export * from './src/timelineEdits';export * from './src/mediaFrameProvider';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {videoSourceFrame,normalizeSpeedRamp,trimLayer,splitLayer,sourceTimeForClip}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const ramp={from:.5,to:2,span:60,offset:0};
test('analytical acceleration integrates elapsed source distance and holds final rate',()=>{
 assert.equal(videoSourceFrame(0,10,1,ramp),10);
 assert.equal(videoSourceFrame(30,10,1,ramp),36.25);
 assert.equal(videoSourceFrame(60,10,1,ramp),85);
 assert.equal(videoSourceFrame(70,10,1,ramp),105);
});
test('freeze retains its source position at every output timestamp',()=>{
 const speedRamp={from:0,to:0,span:60,offset:0};
 assert.equal(sourceTimeForClip(12,{start:10,duration:60,compFps:30,inPoint:2,speedRamp}),2);
 assert.equal(sourceTimeForClip(63,{start:10,duration:60,compFps:30,inPoint:2,speedRamp}),2);
});
test('ramp split and head trim preserve source sampling across the boundary',()=>{
 const layer={id:'v',kind:'video',start:10,duration:80,inPoint:10,speedRamp:ramp,keys:[]};
 const [left,right]=splitLayer(layer,40,30,'right');
 const trimmed=trimLayer(layer,'start',40,30,100);
 assert.equal(left.duration,30);assert.equal(right.start,40);
 for(const f of [40,45,60,89])for(const l of [right,trimmed]){
  assert.ok(Math.abs(videoSourceFrame(f-l.start,l.inPoint,1,l.speedRamp)-videoSourceFrame(f-layer.start,layer.inPoint,1,ramp))<1e-9);
 }
 assert.equal(trimLayer(layer,'start',0,30,100).start,10);
});
test('invalid ramp imports cannot generate negative or nonfinite speeds',()=>{
 assert.deepEqual(normalizeSpeedRamp({from:-2,to:Infinity,span:0,offset:-5}),{from:0,to:1,span:1,offset:0});
});
