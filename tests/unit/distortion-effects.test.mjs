import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/distortionEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector,compileEffectStack}=await load('effects.js');
const {DISTORTION_EFFECTS:defs}=await load('distortionEffects.js');
const {effectPreset}=await load('demoPresets.js');
test('eight advanced distortion effects have unique IDs and shader codes',()=>{
 assert.equal(defs.length,8);assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(EFFECTS.some(e=>e.id===d.id));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.equal(d.params.filter(p=>p.type!=='color').length,4)}
 const shader=compileEffectStack();assert.ok(shader.includes('t>=90&&t<=97'));assert.ok(shader.includes('vec4 flintDistMix'));
 for(let id=90;id<=97;id++)assert.ok(shader.includes('t=='+id));
});
test('distortion slots track independent parameter curves and clamp malformed values',()=>{
 for(const d of defs){const e=createEffect(d.id);
  d.params.filter(p=>p.type!=='color').forEach((p,i)=>{
   const factor=p.key==='angle'?Math.PI/180:1;
   const at=effectVector({...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]},5);
   assert.ok(Math.abs(at[i]-(p.min+p.max)/2*factor)<1e-8,d.id+': '+p.key);
   assert.ok(Math.abs(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i]-p.max*factor)<1e-8);
   assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[p.key]:NaN}},0)[i]));
  });
 }
});
test('soft default and strong are distinct and preserve other parameter values',()=>{
 for(const d of defs){const soft=effectPreset(d,'soft'),base=effectPreset(d,'default'),strong=effectPreset(d,'strong');
 assert.ok(soft.strength<base.strength&&strong.strength>base.strength,d.id);
 for(const p of d.params.filter(p=>p.key!=='strength'))assert.equal(soft[p.key],strong[p.key]);
 }
});
