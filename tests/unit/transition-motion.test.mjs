import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import * as THREE from 'three';
const b=await build({entryPoints:['src/transitionMotion.ts','src/transitions.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {applyTransitionMotion}=await load('transitionMotion.js');
const {TRANSITIONS}=await load('transitions.js');
const transition=type=>({uid:'test',from:'a',to:'b',type,start:0,duration:20,direction:1,intensity:1,easing:'Linear',enabled:true});
test('visible endpoint preserves original pose across every transition',()=>{
 for(const def of TRANSITIONS)for(const incoming of [true,false]){
  const obj=new THREE.Object3D();obj.position.set(10,20,30);obj.rotation.set(.1,.2,.3);obj.scale.set(2,3,4);
  const before=obj.matrix.clone();obj.updateMatrix();before.copy(obj.matrix);
  applyTransitionMotion(obj,transition(def.id),incoming?1:0,incoming,320,180,1);obj.updateMatrix();
  assert.deepEqual(obj.matrix.toArray(),before.toArray(),def.id);
 }
});
test('animated shake honors zero intensity and direction reverses slide motion',()=>{
 const obj=new THREE.Object3D();applyTransitionMotion(obj,transition('camera-shake'),.4,true,320,180,0);assert.equal(obj.position.length(),0);
 const a=new THREE.Object3D(),b=new THREE.Object3D();
 applyTransitionMotion(a,transition('slide-left'),.4,true,320,180,1);applyTransitionMotion(b,{...transition('slide-left'),direction:-1},.4,true,320,180,1);
 assert.notEqual(a.position.x,0);assert.equal(a.position.x,-b.position.x);
});
test('all spatial poses stay finite at representative progress points',()=>{
 for(const def of TRANSITIONS)for(const p of [0,.25,.5,.75,1])for(const incoming of [true,false]){
  const obj=new THREE.Object3D();applyTransitionMotion(obj,transition(def.id),p,incoming,320,180,2);obj.updateMatrix();assert.ok(obj.matrix.elements.every(Number.isFinite),def.id);
 }
});
