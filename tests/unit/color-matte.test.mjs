import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts'],bundle:true,format:'esm',write:false});
const {EFFECTS,createEffect,effectVector,compileEffectStack,editEffectParam}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('color matte is a distinct keyer with an independent shader slot for each numerical control',()=>{
 const d=EFFECTS.find(x=>x.id==='color-matte');assert.equal(d.shader,66);assert.deepEqual(d.kinds,['video','image']);
 assert.ok(compileEffectStack().includes('t==66'));
 const fx=createEffect(d.id);assert.deepEqual(effectVector(fx,0),[.28,.12,.2,.6]);
 for(const [i,p] of d.params.filter(p=>p.type!=='color').entries()){
  const a=editEffectParam(fx,p.key,p.min,0,true),b=editEffectParam(a,p.key,p.max,10,true);
  assert.equal(effectVector(b,0)[i],p.min);assert.equal(effectVector(b,10)[i],p.max);
 }
});
