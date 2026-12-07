import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/masking.ts'],bundle:true,format:'esm',write:false});
const {createMask,maskPathAt,editMaskPath,maskScreenRadius}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('editing interpolated mask path inserts the dragged coordinates at the current frame',()=>{
 const base=createMask('rectangle',1920,1080),end=base.points.map(p=>({...p,x:p.x+100}));
 const keyed={...base,keys:[{frame:0,points:base.points,closed:true},{frame:20,points:end,closed:true}]};
 const before=maskPathAt(keyed,10).points;
 const moved=before.map((p,i)=>({...p,x:p.x+(i===0?25:0)}));
 const edited=editMaskPath(keyed,10,moved,true);
 assert.deepEqual(edited.keys.map(k=>k.frame),[0,10,20]);
 assert.deepEqual(maskPathAt(edited,10).points,moved);
 assert.deepEqual(edited.keys[0],keyed.keys[0]);assert.deepEqual(edited.keys[2],keyed.keys[1]);
 const replaced=editMaskPath(edited,10,before,true);assert.equal(replaced.keys.length,3);
 assert.deepEqual(maskPathAt(replaced,10).points,before);
});
test('editing a static mask changes its points without creating an unsolicited key',()=>{
 const mask=createMask('ellipse',1080,1920),points=mask.points.map(p=>({...p,y:p.y+10}));
 const edited=editMaskPath(mask,7,points,true);
 assert.equal(edited.keys.length,0);assert.deepEqual(edited.points,points);
 assert.notEqual(edited.points[0],points[0]);
});
test('mask hit targets keep a stable screen radius at different viewport and mask scales',()=>{
 for(const [width,scale] of [[360,1],[720,1],[360,2],[360,.5]]){
  const r=maskScreenRadius(22,width,1920,scale);
  assert.ok(Math.abs(r*width/1920*scale-22)<1e-8);
 }
});
