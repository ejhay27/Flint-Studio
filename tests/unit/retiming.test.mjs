import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const result=await build({stdin:{contents:"export * from './src/retiming';export * from './src/timelineEdits';export * from './src/mediaFrameProvider';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {videoSourceFrame,normalizeSpeedRamp,visibleSpeedRamp,speedAt,insertSpeedPoint,trimLayer,splitLayer,sourceTimeForClip}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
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

test('smooth cubic speed has genuinely eased motion and exact integrated time',()=>{
 const r={from:0,to:4,span:100,offset:0,interpolation:'smooth'};
 assert.equal(speedAt(25,r),.625);
 assert.equal(speedAt(50,r),2);
 assert.equal(speedAt(75,r),3.375);
 assert.equal(videoSourceFrame(50,0,1,r),37.5);
 assert.equal(videoSourceFrame(100,0,1,r),200);
 const linear={...r,interpolation:'linear'};
 assert.equal(speedAt(25,linear),1);
 assert.equal(videoSourceFrame(50,0,1,linear),50);
});
test('curved clip trims and point insertion preserve the exact cubic clock',()=>{
 const r={from:0,to:2,span:80,offset:0,interpolation:'smooth',points:[{frame:20,rate:4},{frame:55,rate:.2}]};
 const layer={id:'curve',kind:'video',start:0,duration:80,inPoint:7,speedRamp:r,keys:[]};
 const [,right]=splitLayer(layer,13,30,'right');
 const visible=visibleSpeedRamp(right.speedRamp,right.duration);
 const edited=insertSpeedPoint(visible,17);
 const reloaded=normalizeSpeedRamp(JSON.parse(JSON.stringify(edited)));
 for(let t=0;t<=right.duration;t+=.25){
  const expected=videoSourceFrame(t+13,7,1,r);
  for(const curve of [visible,edited,reloaded])assert.ok(Math.abs(videoSourceFrame(t,right.inPoint,1,curve)-expected)<1e-8);
 }
});
test('smooth speed remains bounded and nondecreasing source time through freeze segments',()=>{
 const r=normalizeSpeedRamp({from:8,to:0,span:80,offset:0,interpolation:'smooth',points:[{frame:20,rate:0},{frame:40,rate:0},{frame:60,rate:8}]});
 let previous=0;
 for(let t=0;t<=80;t+=.1){const v=speedAt(t,r),source=videoSourceFrame(t,0,1,r);assert.ok(v>=0&&v<=8);assert.ok(source>=previous-1e-8);previous=source}
 assert.equal(videoSourceFrame(25,0,1,r),videoSourceFrame(35,0,1,r));
});
