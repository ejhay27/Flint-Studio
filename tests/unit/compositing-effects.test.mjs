import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/compositingEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector,compileEffectStack}=await load('effects.js');
const {COMPOSITING_EFFECTS:defs,isBackdropWrap,LIGHT_WRAP_FRAG}=await load('compositingEffects.js');
const {effectPreset,effectPresetNames}=await load('demoPresets.js');
test('ten new compositing effects have unique shader IDs and valid categories',()=>{
 assert.equal(defs.length,10);assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(EFFECTS.some(e=>e.id===d.id));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.ok(d.params.filter(p=>p.type!=='color').length<=4);}
 assert.ok(compileEffectStack().includes('flintAlphaSample'));
});
test('all compositing parameters pack independently and safely',()=>{
 for(const d of defs){const e=createEffect(d.id);d.params.filter(p=>p.type!=='color').forEach((p,i)=>{
  const key={...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]};
  assert.ok(Math.abs(effectVector(key,5)[i]-(p.min+p.max)/2)<1e-8,d.id+': '+p.key);
  assert.equal(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i],p.max);
  assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[p.key]:NaN}},0)[i]));
 });}
});
test('three distinct preset strengths and explicit backdrop-only path',()=>{
 for(const d of defs){assert.deepEqual(effectPresetNames(d),['soft','default','strong']);assert.ok(effectPreset(d,'soft').strength<effectPreset(d,'strong').strength);}
 const wrap=defs.find(d=>isBackdropWrap(d.shader));assert.equal(wrap.id,'backdrop-light-wrap');assert.ok(!wrap.kinds.includes('adjustment'));
 assert.ok(LIGHT_WRAP_FRAG.includes('texture2D(tBackdrop,uv)'));assert.ok(LIGHT_WRAP_FRAG.includes('gl_FragColor=c'));
});
