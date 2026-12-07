import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/opticalAnalogEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector,compileEffectStack}=await load('effects.js');
const {OPTICAL_ANALOG_EFFECTS:defs}=await load('opticalAnalogEffects.js');
const {effectPreset}=await load('demoPresets.js');
test('optical and analog effects register without duplicate IDs or shader codes',()=>{
 assert.equal(defs.length,10);
 assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);
 assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(EFFECTS.some(e=>e.id===d.id));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.ok(d.description.length>20);assert.equal(d.params.filter(p=>p.type!=='color').length,4)}
 assert.ok(compileEffectStack().includes('t>=76&&t<=85'));
});
test('all scalar parameters map to their own bounded shader slots and animate',()=>{
 for(const d of defs){
  const e=createEffect(d.id),p=d.params.filter(p=>p.type!=='color');
  assert.ok(effectVector(e,0).every(Number.isFinite));
  p.forEach((param,i)=>{
   const factor=['angle','rotation'].includes(param.key)?Math.PI/180:1;
   const lo=param.min,hi=param.max;
   const varied={...e,keys:[{frame:0,params:{[param.key]:lo}},{frame:10,params:{[param.key]:hi}}]};
   assert.ok(Math.abs(effectVector(varied,5)[i]-(lo+hi)/2*factor)<1e-8,d.id+': '+param.key);
   assert.ok(Math.abs(effectVector({...e,params:{...e.params,[param.key]:hi+10000}},0)[i]-hi*factor)<1e-8);
   assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[param.key]:NaN}},0)[i]));
  });
 }
});
test('soft and strong presets remain bounded and differ in effect strength',()=>{
 for(const d of defs){
  const soft=effectPreset(d,'soft'),base=effectPreset(d,'default'),strong=effectPreset(d,'strong');
  assert.ok(soft.strength<base.strength&&strong.strength>base.strength,d.id);
  for(const p of d.params.filter(p=>p.key!=='strength'))assert.equal(soft[p.key],strong[p.key]);
 }
});
