import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/spatialEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,createEffect,effectVector}=await load('effects.js');
const {SPATIAL_EFFECTS:defs,isSpatialShader,reconstructDepth,canUseSpatialDepth,SPATIAL_FRAG}=await load('spatialEffects.js');
const {effectPresetNames}=await load('demoPresets.js');
test('depth reconstructs perspective and orthographic camera distances',()=>{
 for(const d of [.1,1,10,100,1000,5000]){
  const near=.1,far=5000,z=(far-near*far/d)/(far-near);
  assert.ok(Math.abs(reconstructDepth(z,near,far,true)-d)<1e-5);
  assert.ok(Math.abs(reconstructDepth((d-near)/(far-near),near,far,false)-d)<1e-8);
 }
 assert.ok(Number.isNaN(reconstructDepth(.5,0,5000,true)));
 assert.equal(reconstructDepth(0,1,100,false),1);assert.equal(reconstructDepth(1,1,100,false),100);
});
test('depth eligibility excludes flattened groups, shutter samples and reordered effects',()=>{
 const valid={webgl2:true,camera:true,flattened:false,motionBlurred:false,slot:0};
 assert.equal(canUseSpatialDepth(valid),true);
 for(const patch of [{webgl2:false},{camera:false},{flattened:true},{motionBlurred:true},{slot:1}])assert.equal(canUseSpatialDepth({...valid,...patch}),false);
});
test('spatial definitions have unique shader IDs, three presets and bounded animated parameters',()=>{
 assert.equal(defs.length,7);assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(isSpatialShader(d.shader));assert.ok(!d.kinds.includes('adjustment'));assert.deepEqual(effectPresetNames(d),['soft','default','strong']);
 const e=createEffect(d.id);d.params.filter(p=>p.type!=='color').forEach((p,i)=>{
 const factor=p.key==='angle'?Math.PI/180:1;
 const key={...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]};
 assert.ok(Math.abs(effectVector(key,5)[i]-(p.min+p.max)/2*factor)<1e-8);
 assert.ok(Math.abs(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i]-p.max*factor)<1e-8);
 });}
 assert.ok(SPATIAL_FRAG.includes('texture2D(tDepth,vUv)'));
});
