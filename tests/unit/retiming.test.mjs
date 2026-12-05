import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const result=await build({stdin:{contents:"export * from './src/retiming';export * from './src/timelineEdits';export * from './src/mediaFrameProvider';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {videoSourceFrame,normalizeSpeedRamp,visibleSpeedRamp,trimLayer,splitLayer,sourceTimeForClip}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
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

test('multipoint speed curve integrates each segment and maintains split continuity',()=>{
 const r={from:1,to:0,span:60,offset:0,points:[{frame:20,rate:3},{frame:40,rate:1}]};
 assert.equal(videoSourceFrame(20,0,1,r),40);
 assert.equal(videoSourceFrame(40,0,1,r),80);
 assert.equal(videoSourceFrame(60,0,1,r),90);
 assert.equal(videoSourceFrame(80,0,1,r),90);
 const layer={id:'v',kind:'video',start:0,duration:60,inPoint:0,speedRamp:r,keys:[]};
 const [,right]=splitLayer(layer,25,30,'right');
 const visible=visibleSpeedRamp(right.speedRamp,right.duration);
 for(let t=0;t<=right.duration;t+=.5)assert.ok(Math.abs(videoSourceFrame(t,right.inPoint,1,visible)-videoSourceFrame(t+25,0,1,r))<1e-9);
});
test('duplicate, malformed and out-of-range control points normalize safely',()=>{
 const r=normalizeSpeedRamp({from:1,to:1,span:60,offset:0,points:[{frame:20,rate:2},{frame:20,rate:9},{frame:0,rate:3},{frame:70,rate:2},{frame:30,rate:NaN}]});
 assert.deepEqual(r.points,[{frame:20,rate:8}]);
});
