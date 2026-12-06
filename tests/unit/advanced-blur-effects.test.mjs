import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/advancedBlurEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector}=await load('effects.js');
const {ADVANCED_BLUR_EFFECTS:defs,isAdvancedBlurShader,blurTapCount,ADVANCED_BLUR_FRAG}=await load('advancedBlurEffects.js');
const {effectPresetNames,effectPreset}=await load('demoPresets.js');
test('advanced blur definitions have unique shader IDs, valid categories and three presets',()=>{
 assert.equal(defs.length,8);
 assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);
 assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(isAdvancedBlurShader(d.shader));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.deepEqual(effectPresetNames(d),['soft','default','strong']);assert.ok(effectPreset(d,'soft').strength<effectPreset(d,'strong').strength)}
});
test('all blur parameters animate independently and remain bounded',()=>{
 for(const d of defs){const e=createEffect(d.id);
 d.params.forEach((p,i)=>{
 const factor=p.key==='angle'?Math.PI/180:1;
 const keyed={...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]};
 assert.ok(Math.abs(effectVector(keyed,5)[i]-(p.min+p.max)/2*factor)<1e-8,d.id+': '+p.key);
 assert.ok(Math.abs(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i]-p.max*factor)<1e-8);
 assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[p.key]:NaN}},0)[i]));
 });}
});
test('preview tap budget is bounded and export always uses full sample count',()=>{
 for(const [scale,taps] of [[.1,8],[.49,8],[.5,12],[.89,12],[.9,24],[1,24]]){
 assert.equal(blurTapCount(false,scale),taps);assert.equal(blurTapCount(true,scale),24);
 }
 assert.ok(ADVANCED_BLUR_FRAG.includes('premult(center)'));
 assert.ok(ADVANCED_BLUR_FRAG.includes('j<24'));
 assert.ok(ADVANCED_BLUR_FRAG.includes('uAspect'));
});
