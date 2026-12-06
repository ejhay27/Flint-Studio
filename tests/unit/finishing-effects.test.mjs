import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/finishingEffects.ts','src/demoPresets.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {EFFECTS,EFFECT_CATEGORIES,createEffect,effectVector}=await load('effects.js');
const {FINISHING_EFFECTS:defs,isFinishingShader,highlightCurve,hueDistance,FINISHING_FRAG}=await load('finishingEffects.js');
const {effectPresetNames,effectPreset}=await load('demoPresets.js');
test('finishing FX complete the 150 unique effect catalog',()=>{
 assert.equal(defs.length,8);assert.equal(EFFECTS.length,150);
 assert.equal(new Set(EFFECTS.map(d=>d.id)).size,150);assert.equal(new Set(EFFECTS.map(d=>d.shader)).size,150);
 for(const d of defs){assert.ok(isFinishingShader(d.shader));assert.ok(EFFECT_CATEGORIES.includes(d.category));assert.ok(FINISHING_FRAG.includes('uMode=='+d.shader)||d.shader===147&&FINISHING_FRAG.includes('uMode==146||uMode==147'));assert.deepEqual(effectPresetNames(d),['soft','default','strong']);assert.ok(effectPreset(d,'soft').strength<effectPreset(d,'strong').strength)}
});
test('finishing scalar keys animate independently with bounded values and hue units',()=>{
 for(const d of defs){const e=createEffect(d.id);d.params.filter(p=>p.type!=='color').forEach((p,i)=>{
 const factor=['angle','width','feather'].includes(p.key)?1/360:1;
 const keyed={...e,keys:[{frame:0,params:{[p.key]:p.min}},{frame:10,params:{[p.key]:p.max}}]};
 assert.ok(Math.abs(effectVector(keyed,5)[i]-(p.min+p.max)/2*factor)<1e-8,d.id+': '+p.key);
 assert.ok(Math.abs(effectVector({...e,params:{...e.params,[p.key]:1e6}},0)[i]-p.max*factor)<1e-8);
 assert.ok(Number.isFinite(effectVector({...e,params:{...e.params,[p.key]:NaN}},0)[i]));
 });}
});
test('highlight curve preserves tones below the knee and compresses monotonically above it',()=>{
 assert.equal(highlightCurve(.4,.65,2),.4);assert.equal(highlightCurve(.65,.65,2),.65);
 let last=0;for(let i=0;i<=100;i++){const x=i/100,y=highlightCurve(x,.65,2);assert.ok(y>=last-1e-12);assert.ok(y<=x+1e-12);last=y}
 assert.ok(highlightCurve(1,.65,4)<highlightCurve(1,.65,1));
});
test('hue masks handle wrap-around and finishing shader preserves alpha',()=>{
 assert.ok(Math.abs(hueDistance(.98,.02)-.04)<1e-10);assert.equal(hueDistance(0,.5),.5);assert.equal(hueDistance(1,0),0);
 assert.ok(FINISHING_FRAG.includes('j<12'));assert.ok(FINISHING_FRAG.includes('clamp(mix(c.rgb,result,amount),0.,1.),c.a'));
});
