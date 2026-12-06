import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/groupMotion.ts'],bundle:true,format:'esm',write:false});
const {sampleLayerPose,ancestorGroupOpacity,inheritedPlanarPose}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const layer=(id,p={})=>({id,kind:'shape',x:500,y:300,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1,keys:[],...p});
test('sampling clamps outside keyframe range, including nonlinear curves',()=>{
 const l=layer('a',{easing:'Spring',keys:[{...layer('k',{x:100}),frame:10},{...layer('k',{x:200}),frame:20}]});
 assert.equal(sampleLayerPose(l,0).x,100);assert.equal(sampleLayerPose(l,30).x,200);
});
test('nested planar transforms and opacity compose in parent order',()=>{
 const root=layer('root',{kind:'group',scale:2,opacity:.5,x:600}),g=layer('g',{kind:'group',parentId:'root',x:510,opacity:.5}),a=layer('a',{parentId:'g',x:505,opacity:.8});
 const pose=inheritedPlanarPose(a,sampleLayerPose(a,0),[root,g,a],0,1000,600);
 assert.equal(pose.x,630);assert.equal(pose.scale,2);assert.equal(pose.opacity,.2);assert.equal(ancestorGroupOpacity(a,[root,g,a],0),.25);
});
