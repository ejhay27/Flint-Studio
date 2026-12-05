import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/layerGroups.ts'],bundle:true,format:'esm',write:false});
const {groupLayers,ungroupLayers}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const layer=(id,p={})=>({id,name:id,kind:'shape',x:500,y:300,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1,visible:true,locked:false,keys:[],...p});
test('grouping siblings keeps parent, original layer order and keyframes',()=>{
 const a=layer('a',{parentId:'outer',keys:[{frame:4,x:700}]}),b=layer('b',{parentId:'outer'}),outside=layer('outside'),outer=layer('outer',{kind:'group'});
 const group=layer('g',{kind:'group'});const result=groupLayers([outer,a,outside,b],['a','b'],group);
 assert.deepEqual(result.map(l=>l.id),['outer','g','a','outside','b']);
 assert.equal(result[1].parentId,'outer');assert.equal(result[2].parentId,'g');assert.deepEqual(result[2].keys,a.keys);
 assert.throws(()=>groupLayers([outer,a,outside],['a','outside'],group),/same parent/);
});
test('ungroup composes translation, scale, rotation and animated child poses',()=>{
 const group=layer('g',{kind:'group',parentId:'outer',x:550,y:320,z:3,scale:2,rotation:90});
 const child=layer('a',{parentId:'g',x:510,y:300,z:5,scale:1.5,rotation:10,keys:[{...layer('k',{x:500,y:310}),frame:7}]});
 const [a]=ungroupLayers([group,child],'g',1000,600);
 assert.equal(a.parentId,'outer');assert.ok(Math.abs(a.x-550)<1e-8);assert.equal(a.y,340);assert.equal(a.z,13);assert.equal(a.scale,3);assert.equal(a.rotation,100);
 assert.equal(a.keys[0].frame,7);assert.equal(a.keys[0].x,530);assert.equal(a.keys[0].y,320);
});
test('ungroup protects animation and locked children, retains hidden state',()=>{
 const g=layer('g',{kind:'group',visible:false}),a=layer('a',{parentId:'g'});
 assert.equal(ungroupLayers([g,a],'g',1000,600)[0].visible,false);
 assert.throws(()=>ungroupLayers([{...g,keys:[{frame:0}]},a],'g',1000,600),/animation/);
 assert.throws(()=>ungroupLayers([g,{...a,locked:true}],'g',1000,600),/Unlock/);
});
