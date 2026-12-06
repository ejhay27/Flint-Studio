import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/transitionTiming.ts'],bundle:true,format:'esm',write:false});
const {transitionProgressAt,transitionIntensityAt,resolveTransition,resolvedTransitions,transitionConflict,transitionRoleCode}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const clips=[{id:'a',kind:'video',start:0,duration:30},{id:'b',kind:'image',start:20,duration:20},{id:'c',kind:'shape',start:24,duration:20}];
const t={uid:'t',from:'a',to:'b',type:'crossfade',start:20,duration:10,direction:1,intensity:1,easing:'Linear',enabled:true,keys:[{frame:20,intensity:0},{frame:29,intensity:2}]};
test('transition reaches exact endpoints on actual rendered frames, including a one-frame cut',()=>{
 assert.equal(transitionProgressAt(t,20,x=>x),0);
 assert.equal(transitionProgressAt(t,29,x=>x),1);
 assert.equal(transitionProgressAt({...t,duration:1},20,x=>x),1);
 assert.equal(transitionProgressAt({...t,curve:{mode:'ease-in'}},24.5,x=>x),.25);
});
test('moving or trimming clips reanchors keys and clamps overlap without extending footage',()=>{
 const moved=resolveTransition(t,[{...clips[0],start:10},{...clips[1],start:36}]);
 assert.equal(moved.start,36);assert.equal(moved.duration,4);
 assert.deepEqual(moved.keys.map(k=>k.frame),[36,45]);
 assert.equal(resolveTransition(t,[clips[0],{...clips[1],start:30}]),null);
 assert.equal(resolveTransition(t,[clips[0],{...clips[1],parentId:'g'}]),null);
 assert.equal(t.start,20);
});
test('conflicting transitions share a clip and overlapping time, not merely the same frame',()=>{
 const next={...t,uid:'u',to:'c',start:24,duration:5};
 assert.ok(transitionConflict(t,next));assert.equal(resolvedTransitions([t,next],clips).length,1);
 assert.equal(transitionConflict(t,{...next,start:30}),false);
 assert.equal(resolvedTransitions([{...t,enabled:false},next],clips)[0].uid,'u');
});
test('reversed direction preserves incoming and outgoing role bits',()=>{
 for(const incoming of [false,true])for(const dir of [-1,1]){const code=transitionRoleCode(incoming,dir);assert.equal(code%2,incoming?1:0);assert.equal(code>=2,dir<0)}
});
test('intensity interpolation clamps values and handles duplicate and fractional keyframes',()=>{
 assert.equal(transitionIntensityAt({...t,keys:[{frame:0,intensity:0},{frame:.5,intensity:1},{frame:.5,intensity:2}]},.25),1);
 assert.equal(transitionIntensityAt({...t,keys:[],intensity:99},0),2);
});

test('invalid frame and duration inputs never emit non-finite transition values',()=>{
 for(const bad of [NaN,Infinity,-Infinity]){
  assert.equal(transitionProgressAt(t,bad,x=>x),0);
  assert.equal(transitionProgressAt({...t,start:bad},20,x=>x),0);
  assert.equal(transitionProgressAt({...t,duration:bad},20,x=>x),0);
  assert.equal(transitionIntensityAt(t,bad),1);
 }
 assert.equal(transitionProgressAt({...t,duration:0},20,x=>x),0);
 assert.equal(transitionProgressAt(t,24.5,()=>NaN),.5);
});
test('intensity key values are bounded before interpolation',()=>{
 const keys=[{frame:20,intensity:-Number.MAX_VALUE},{frame:30,intensity:Number.MAX_VALUE}];
 assert.equal(transitionIntensityAt({...t,keys},25),1);
 assert.equal(transitionIntensityAt({...t,keys},20),0);
 assert.equal(transitionIntensityAt({...t,keys},30),2);
});
test('invalid clip and transition durations do not resolve as renderable transitions',()=>{
 for(const duration of [0,-1,NaN,Infinity]){
  assert.equal(resolveTransition({...t,duration},clips),null);
  assert.equal(resolveTransition(t,[clips[0],{...clips[1],duration}]),null);
 }
});
