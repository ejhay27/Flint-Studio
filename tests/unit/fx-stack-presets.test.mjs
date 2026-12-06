import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/fxStackPresets.ts','src/effects.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {captureFxStack,remapFxStack,normalizeFxPresets,fxPresetStorage,validateFxApply}=await load('fxStackPresets.js');
const {createEffect,animatedEffectParams}=await load('effects.js');
const effect=()=>({...createEffect('brightness-contrast'),keys:[{frame:30,params:{brightness:0},curves:{brightness:{mode:'ease-in'}}},{frame:60,params:{brightness:.6}}]});
test('capture is clip-relative, deep-cloned and preserves sparse easing',()=>{
 const e=effect(),s=captureFxStack([e],30,31,30);
 assert.deepEqual(s.effects[0].keys.map(k=>k.frame),[0,30]);
 assert.equal(s.effects[0].keys[0].curves.brightness.mode,'ease-in');
 s.effects[0].keys[0].params.brightness=.4;
 assert.equal(e.keys[0].params.brightness,0);
});
test('fit remaps keyframe timing and retains the animated curve',()=>{
 const s=captureFxStack([effect()],30,31,30);
 const [e]=remapFxStack(s,100,61,60,'fit',()=> 'new-id');
 assert.equal(e.uid,'new-id');assert.deepEqual(e.keys.map(k=>k.frame),[100,160]);
 assert.ok(Math.abs(animatedEffectParams(e,130).brightness-.15)<1e-9);
});
test('seconds and frame-offset modes differ across composition frame rates',()=>{
 const s=captureFxStack([effect()],30,31,30);
 assert.deepEqual(remapFxStack(s,90,200,60,'seconds',()=> 'a')[0].keys.map(k=>k.frame),[90,150]);
 assert.deepEqual(remapFxStack(s,90,200,60,'frames',()=> 'b')[0].keys.map(k=>k.frame),[90,120]);
});
test('fractional fit remapping retains dense keys in short clips',()=>{
 const e={...effect(),keys:[0,1,2,3].map(frame=>({frame,params:{brightness:frame/10}}))};
 const out=remapFxStack(captureFxStack([e],0,4,30),10,2,30,'fit',()=> 'x')[0];
 assert.equal(out.keys.length,4);assert.equal(out.keys[0].frame,10);assert.equal(out.keys[3].frame,11);
});
test('legacy absolute presets preserve timing; malformed collections are discarded',()=>{
 const presets=normalizeFxPresets([{id:'a',name:'Old',effects:[effect()]},{id:'b',name:'Bad',effects:[{type:'bad'}]},{id:'a',name:'Duplicate',effects:[effect()]}]);
 assert.equal(presets.length,1);assert.equal(presets[0].relative,false);
 assert.deepEqual(remapFxStack(presets[0],200,100,60,'fit',()=> 'new')[0].keys.map(k=>k.frame),[30,60]);
});
test('capacity, compatibility and storage bounds are enforced before applying',()=>{
 const s=captureFxStack([effect()],30,31,30);
 assert.equal(validateFxApply(s,'shape',[],false),null);assert.ok(validateFxApply(s,'audio',[],false));
 assert.ok(validateFxApply(s,'shape',Array(16).fill(effect()),false));
 assert.equal(validateFxApply(s,'shape',Array(16).fill(effect()),true),null);
 assert.throws(()=>fxPresetStorage(Array(65).fill({...s,id:'a',name:'Preset'})),/full/);
 assert.throws(()=>fxPresetStorage([{...s,id:'a',name:'x'.repeat(2*1024*1024)}]),/exceeds/);
});
