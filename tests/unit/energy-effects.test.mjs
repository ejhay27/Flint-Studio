import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/energyEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector}=await load('effects.js');
const {ENERGY_EFFECTS:defs,isEnergyShader,ENERGY_FRAG}=await load('energyEffects.js');
const {effectPresetNames,effectPreset}=await load('demoPresets.js');
test('energy registry has ten distinct shader modes and three presets per effect',()=>{
 assert.equal(defs.length,10);assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(isEnergyShader(d.shader));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.ok(ENERGY_FRAG.includes('uMode=='+d.shader));assert.deepEqual(effectPresetNames(d),['soft','default','strong']);assert.ok(effectPreset(d,'soft').strength<effectPreset(d,'strong').strength);}
 assert.equal(isEnergyShader(132),false);assert.equal(isEnergyShader(143),false);
});
test('energy seeds and animated scalars are bounded and independently packed',()=>{
 for(const d of defs){const e=createEffect(d.id);const p=d.params.filter(p=>p.type!=='color');assert.equal(p.length,4);assert.equal(p[3].key,'seed');
 p.forEach((q,i)=>{
  const keyed={...e,keys:[{frame:0,params:{[q.key]:q.min}},{frame:10,params:{[q.key]:q.max}}]};
  assert.ok(Math.abs(effectVector(keyed,5)[i]-(q.min+q.max)/2)<1e-8,d.id+': '+q.key);
  assert.equal(effectVector({...e,params:{...e.params,[q.key]:1e6}},0)[i],q.max);
  assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[q.key]:NaN}},0)[i]));
 });}
});
test('procedural generator bounds loops, uses timeline time and composites alpha',()=>{
 assert.ok(ENERGY_FRAG.includes('j<20'));assert.ok(ENERGY_FRAG.includes('uTime*uParams.z'));
 assert.ok(ENERGY_FRAG.includes('alpha+c.a*(1.-alpha)'));assert.ok(ENERGY_FRAG.includes('if(amount<=0.)'));
});
