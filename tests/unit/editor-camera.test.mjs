import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/editorCamera.ts'],bundle:true,format:'esm',write:false});
const {defaultEditorPose,editorBasis,navigateEditor,zoomEditor,makeEditorCamera,useShotCamera,shotTransformFromEditor}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('viewport navigation preserves the input and orbit radius',()=>{
 const p=defaultEditorPose(1080),q=navigateEditor(p,'perspective','orbit',100,50,400);
 assert.equal(p.yaw,0);assert.equal(p.pitch,0);assert.equal(q.distance,p.distance);
 assert.notEqual(q.yaw,p.yaw);assert.notEqual(q.pitch,p.pitch);
 assert.deepEqual(q.target,p.target);
 assert.ok(Math.abs(makeEditorCamera(q,'perspective',16/9).position.length()-p.distance)<1e-8);
});
test('orthographic viewpoints are finite and have orthogonal camera basis',()=>{
 for(const view of ['front','top','side']){
  const p=defaultEditorPose(1080),c=makeEditorCamera(p,view,16/9),basis=editorBasis(p,view);
  assert.equal(c.isOrthographicCamera,true);
  assert.ok(c.matrixWorld.elements.every(Number.isFinite));
  assert.ok(Math.abs(basis.outward.dot(basis.up))<1e-8);
  assert.notDeepEqual(navigateEditor(p,view,'pan',30,30,400).target,p.target);
 }
});
test('zoom and malformed navigation stay bounded',()=>{
 const p=defaultEditorPose(1080);
 assert.equal(zoomEditor(p,0),p);assert.equal(zoomEditor(p,1e9).distance,40000);assert.equal(zoomEditor(p,1e-9).distance,10);
 assert.equal(navigateEditor(p,'perspective','pan',NaN,0,400),p);
});
test('export and precision workflows always use the shot camera',()=>{
 assert.equal(useShotCamera(false,false,false),false);
 for(const flags of [[true,false,false],[false,true,false],[false,false,true]])assert.equal(useShotCamera(...flags),true);
});
test('matching neutral editor view uses standard shot coordinate conventions',()=>{
 const p=defaultEditorPose(1080),t=shotTransformFromEditor(p,1920,1080);
 assert.equal(t.x,960);assert.equal(t.y,540);assert.equal(t.z,p.distance);
 assert.ok(Math.abs(t.rotationX)+Math.abs(t.rotationY)+Math.abs(t.rotation)<1e-8);
 const moved=shotTransformFromEditor(navigateEditor(p,'perspective','orbit',200,40,400),1920,1080);
 assert.ok(Object.values(moved).every(Number.isFinite));assert.notEqual(moved.x,t.x);
});
