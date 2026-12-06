import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/colorGrading';export * from './src/effects';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {GRADING_EFFECTS,EFFECTS,createEffect,effectVector,editEffectParam,compileEffectStack}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('grading extends stable shader IDs and exposes four distinct controls per effect',()=>{
 assert.equal(GRADING_EFFECTS.length,4);
 assert.deepEqual(GRADING_EFFECTS.map(d=>d.shader),[62,63,64,65]);
 assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of GRADING_EFFECTS){
  assert.equal(d.params.length,4);
  assert.ok(compileEffectStack().includes('t=='+d.shader));
  assert.equal(EFFECTS.find(x=>x.id===d.id),d);
 }
});
test('each grading control is keyframeable, packed to its own slot and serializable',()=>{
 for(const def of GRADING_EFFECTS){
  const original=createEffect(def.id);
  for(const [i,p] of def.params.entries()){
   const a=editEffectParam(original,p.key,p.min,0,true);
   const b=editEffectParam(a,p.key,p.max,10,true);
   const reloaded=JSON.parse(JSON.stringify(b));
   assert.equal(effectVector(reloaded,0)[i],p.min);
   assert.equal(effectVector(reloaded,10)[i],p.max);
   const mid=(p.min+p.max)/2;
   assert.ok(Math.abs(effectVector(reloaded,5)[i]-(p.step===1?Math.round(mid):mid))<1e-12);
  }
 }
});
test('invalid imported grading values are finite and range bounded',()=>{
 for(const d of GRADING_EFFECTS){
  const e=createEffect(d.id);
  d.params.forEach(p=>{e.params[p.key]='not a number'});
  assert.deepEqual(effectVector(e,0),effectVector(createEffect(d.id),0));
  d.params.forEach(p=>{e.params[p.key]=100000});
  assert.deepEqual(effectVector(e,0),d.params.map(p=>p.max));
 }
});
