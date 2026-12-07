import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/stylizationEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector}=await load('effects.js');
const {STYLIZATION_EFFECTS:defs,isStylizationShader,STYLIZATION_FRAG}=await load('stylizationEffects.js');
const {effectPresetNames,effectPreset}=await load('demoPresets.js');
test('stylization registry preserves unique IDs and shader codes, and provides three presets',()=>{
 assert.equal(defs.length,10);assert.equal(new Set(EFFECTS.map(d=>d.id)).size,EFFECTS.length);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,EFFECTS.length);
 for(const d of defs){assert.ok(isStylizationShader(d.shader));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.deepEqual(effectPresetNames(d),['soft','default','strong']);assert.ok(effectPreset(d,'soft').strength<effectPreset(d,'strong').strength);assert.ok(STYLIZATION_FRAG.includes('uMode=='+d.shader))}
 assert.equal(isStylizationShader(122),false);assert.equal(isStylizationShader(133),false);
});
test('every stylization scalar is independently animated and bounded',()=>{
 for(const d of defs){const e=createEffect(d.id);d.params.filter(p=>p.type!=='color').forEach((p,i)=>{
  const factor=p.key==='angle'?Math.PI/180:1;
  const keyed={...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]};
  assert.ok(Math.abs(effectVector(keyed,5)[i]-(p.min+p.max)/2*factor)<1e-8,d.id+': '+p.key);
  assert.ok(Math.abs(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i]-p.max*factor)<1e-8);
  assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[p.key]:NaN}},0)[i]));
 });}
});
test('stylization pass retains alpha and uses bounded neighborhoods',()=>{
 assert.ok(STYLIZATION_FRAG.includes('if(amount<=0.||c.a<=.00001)'));
 assert.ok(STYLIZATION_FRAG.includes('clamp(mix(c.rgb,result,amount),0.,1.),c.a'));
 assert.ok(STYLIZATION_FRAG.includes('j<4'));assert.ok(STYLIZATION_FRAG.includes('k<=4'));
});
