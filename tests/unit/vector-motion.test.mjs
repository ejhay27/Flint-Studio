import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/vectorMotion.ts','src/vectorNodes.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=async f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith(f)).text).toString('base64'));
const {setVectorKey,vectorContoursAt,vectorPathAt,normalizeVectorKeys}=await load('vectorMotion.js');
const {primitiveContour,moveVectorNode,splitVectorSegment}=await load('vectorNodes.js');
test('morph interpolates anchor and both relative handles, clamps endpoints',()=>{
 const a=primitiveContour('ellipse');const n=a.nodes[0],p=moveVectorNode(a,0,'point',{x:n.point.x+100,y:n.point.y});const end=moveVectorNode(p,0,'out',{x:p.nodes[0].point.x+30,y:p.nodes[0].point.y+100});
 const keys=setVectorKey(setVectorKey([],0,[a]),10,[end]);const mid=vectorContoursAt(keys,5)[0].nodes[0];
 assert.ok(Math.abs(mid.point.x-(n.point.x+50))<1e-9);assert.ok(Math.abs(mid.out.x-15)<1e-9);assert.ok(Math.abs(mid.out.y-(n.out.y+100)/2)<1e-9);
 assert.equal(vectorContoursAt(keys,-1),keys[0].contours);assert.equal(vectorContoursAt(keys,12),keys[1].contours);
 assert.ok(vectorPathAt({vectorKeys:keys},5).startsWith('M'));
});
test('topology changes rejected and invalid imported keys ignored',()=>{
 const a=primitiveContour('ellipse'),keys=setVectorKey([],0,[a]);
 assert.throws(()=>setVectorKey(keys,5,[splitVectorSegment(a,0)]),/matching/);
 assert.equal(normalizeVectorKeys([{frame:0,contours:[a]},{frame:5,contours:[splitVectorSegment(a,0)]}]),undefined);
 assert.equal(normalizeVectorKeys([{frame:NaN,contours:[a]}]),undefined);
});
test('path keys replace same frame and support independent easing',()=>{
 const a=primitiveContour('rectangle'),b=moveVectorNode(a,0,'point',{x:20,y:-180});
 let keys=setVectorKey(setVectorKey([],10,[b]),0,[a]);keys=setVectorKey(keys,10,[b]);assert.equal(keys.length,2);
 assert.equal(vectorContoursAt(keys,5,'Ease in')[0].nodes[0].point.x,-130);
});
