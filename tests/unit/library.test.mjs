import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/effects'; export * from './src/effectLibrary';",resolveDir:process.cwd(),loader:'ts'},bundle:true,format:'esm',write:false});
const {EFFECTS,LIBRARY_EFFECTS,createEffect,effectVector,animatedEffectParams,editEffectParam,compileEffectStack}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
test('library batch preserves the original17 IDs and adds12 unique real shader operations',()=>{
 assert.equal(EFFECTS.filter(d=>d.shader<=29).length,29);assert.equal(LIBRARY_EFFECTS.filter(d=>d.shader<=29).length,12);
 assert.deepEqual(EFFECTS.slice(0,17).map(x=>x.id),['gaussian-blur','box-blur','glow','rgb-split','wave-warp','ripple','pixelate','mirror','chroma-key','film-grain','scanlines','posterize','sepia','negative','brightness-contrast','hue-shift','turbulence']);
 assert.equal(new Set(EFFECTS.map(x=>x.id)).size,EFFECTS.length);
 assert.equal(new Set(EFFECTS.map(x=>x.shader)).size,EFFECTS.length);
 for(const def of LIBRARY_EFFECTS.filter(d=>d.shader<=29))assert.ok(compileEffectStack().includes(`t==${def.shader}`),def.id);
});
test('every new numeric parameter reaches a shader slot, including animated edits',()=>{
 for(const def of LIBRARY_EFFECTS){
  const e=createEffect(def.id),before=effectVector(e,0);
  for(const p of def.params.filter(x=>x.type!=='color')){
   const value=Number(e.params[p.key])===p.max?p.min:p.max;
   const edited=editEffectParam(e,p.key,value,10,true);
   assert.notDeepEqual(effectVector(edited,10),before,`${def.id}.${p.key}`);
   assert.equal(animatedEffectParams(edited,10)[p.key],value);
   assert.ok(effectVector(edited,10).every(Number.isFinite));
  }
 }
});
test('new scalar packing preserves named units and order',()=>{
 assert.deepEqual(effectVector(createEffect('vignette'),0),[.7,.05,.35,0]);
 assert.deepEqual(effectVector(createEffect('emboss'),0),[1,.012,0,0]);
 assert.deepEqual(effectVector(createEffect('checker-pattern'),0),[12,.35,0,0]);
 assert.equal(effectVector(createEffect('swirl'),0)[0],Math.PI/2);
});
test('tint and procedural colors keep ordinary sparse color keyframes',()=>{
 for(const type of ['color-tint','checker-pattern']){
  const e=createEffect(type),first=editEffectParam(e,'keyColor','#000000',0,true);
  const second=editEffectParam(first,'keyColor','#ffffff',10,true);
  assert.equal(animatedEffectParams(second,5).keyColor,'#808080');
  assert.equal(e.keys.length,0);assert.equal(second.keys.length,2);
 }
});
test('batch preserves serialization without opaque renderer modes',()=>{
 for(const def of LIBRARY_EFFECTS){
  const effect=createEffect(def.id),loaded=JSON.parse(JSON.stringify(effect));
  assert.deepEqual(effectVector(loaded,0),effectVector(effect,0));
  assert.deepEqual(Object.keys(loaded).sort(),['enabled','keys','params','type','uid']);
 }
});
