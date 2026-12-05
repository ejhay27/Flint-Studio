import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const built=await build({stdin:{contents:"export * from './src/effects';export * from './src/effectLibraryBatch';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {BATCH_EFFECTS,EFFECTS,createEffect,effectVector,editEffectParam,animatedEffectParams}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
test('second batch has 32 unique algorithms without changing existing IDs',()=>{
 assert.equal(BATCH_EFFECTS.length,32);
 assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);
 assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 assert.deepEqual(BATCH_EFFECTS.map(d=>d.shader),Array.from({length:32},(_,i)=>i+30));
});
test('every numeric batch control reaches its scalar slot and holds keyed endpoints',()=>{
 for(const def of BATCH_EFFECTS)for(const param of def.params.filter(p=>p.type!=='color')){
  const original=createEffect(def.id),before=structuredClone(original);
  const keyed=editEffectParam(original,param.key,param.min,10,true);
  const end=editEffectParam(keyed,param.key,param.max,20);
  const slot=param.key==='amount'?0:1;
  assert.equal(effectVector(end,0)[slot],param.min,def.id+'/'+param.key);
  assert.equal(effectVector(end,30)[slot],param.max,def.id+'/'+param.key);
  assert.ok(Math.abs(effectVector(end,15)[slot]-(param.min+param.max)/2)<1e-12,def.id+'/'+param.key);
  assert.deepEqual(original,before);
 }
});
test('batch color controls survive JSON round trips and interpolate ordinary keys',()=>{
 for(const def of BATCH_EFFECTS.filter(d=>d.params.some(p=>p.type==='color'))){
  const fx=createEffect(def.id);
  const a=editEffectParam(fx,'keyColor','#ff0000',0,true);
  const b=editEffectParam(a,'keyColor','#0000ff',10);
  assert.equal(animatedEffectParams(JSON.parse(JSON.stringify(b)),5).keyColor,'#800080');
 }
});
