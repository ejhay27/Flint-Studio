import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/vectorNodes.ts'],bundle:true,format:'esm',write:false});
const {primitiveContour,contourPath,moveVectorNode,setNodeMode,splitVectorSegment,removeVectorNode,setContourClosed}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const cubic=(a,b,t)=>{const u=1-t;return ['x','y'].map(k=>u**3*a.point[k]+3*u*u*t*(a.point[k]+a.out[k])+3*u*t*t*(b.point[k]+b.in[k])+t**3*b.point[k])};
test('subdivision preserves the original cubic exactly',()=>{
 const c=primitiveContour('ellipse'),d=splitVectorSegment(c,0);
 assert.equal(d.nodes.length,5);
 for(const t of [0,.1,.25,.5,.7,1]){
  const old=cubic(c.nodes[0],c.nodes[1],t),next=t<=.5?cubic(d.nodes[0],d.nodes[1],2*t):cubic(d.nodes[1],d.nodes[2],2*t-1);
  assert.ok(Math.hypot(old[0]-next[0],old[1]-next[1])<1e-8);
 }
});
test('smooth handle movement mirrors direction and retains opposing length',()=>{
 const c=primitiveContour('ellipse'),p=c.nodes[0].point,len=Math.abs(c.nodes[0].in.y),d=moveVectorNode(c,0,'out',{x:p.x+50,y:p.y});
 assert.equal(d.nodes[0].in.x,-len);assert.ok(Math.abs(d.nodes[0].in.y)<1e-8);assert.equal(c.nodes[0].out.x,0);
 const corner=setNodeMode(d,0,false);assert.deepEqual(corner.nodes[0].out,{x:0,y:0});
});
test('open contour omits close command and enforces minimum anchors',()=>{
 const c=primitiveContour('triangle'),o=setContourClosed(c,false);
 assert.ok(contourPath(c).endsWith('Z'));assert.ok(!contourPath(o).endsWith('Z'));assert.equal(removeVectorNode(c,0),c);
 const d=removeVectorNode(o,0);assert.equal(d.nodes.length,2);assert.equal(setContourClosed(d,true),d);
});
