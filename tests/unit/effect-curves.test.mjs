import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effects.ts','src/effectCurves.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {createEffect,animatedEffectParams:at,editEffectParam,effectVector}=await load('effects.js');
const {fxEase,normalizeFxCurve,canonicalFxKeys,fxTrack,setFxCurve,removeFxKey,moveFxKey}=await load('effectCurves.js');
const make=()=>({...createEffect('brightness-contrast'),keys:[{frame:0,params:{brightness:0,contrast:1}},{frame:10,params:{brightness:1,contrast:2}}]});
test('each outgoing parameter curve affects only its own track and GPU sampling',()=>{
 const e=setFxCurve(make(),'brightness',0,{mode:'ease-in'});
 assert.equal(at(e,5).brightness,.25);assert.equal(at(e,5).contrast,1.5);assert.equal(effectVector(e,5)[0],.25);
 const h=setFxCurve(e,'brightness',0,{mode:'hold'});assert.equal(at(h,9.999).brightness,0);assert.equal(at(h,10).brightness,1);
 assert.equal(at(e,-1).brightness,0);assert.equal(at(e,20).brightness,1);
});
test('bounded Bezier solves time-axis position and preserves endpoints',()=>{
 for(const mode of ['linear','hold','ease-in','ease-out','ease-in-out','bezier']){assert.equal(fxEase(0,{mode}),0);assert.equal(fxEase(1,{mode}),1)}
 const c={mode:'bezier',handles:[0,0,1,1]};assert.ok(Math.abs(fxEase(.37,c)-.37)<1e-6);
 assert.deepEqual(normalizeFxCurve({mode:'bezier',handles:[-1,3,NaN,.6]}).handles,[0,1,.25,.6]);
});
test('moving or deleting a sparse key preserves sibling tracks and outgoing curve',()=>{
 const e=setFxCurve(make(),'brightness',0,{mode:'ease-out'});
 const moved=moveFxKey(e,'brightness',0,7,.2,0,10);
 assert.deepEqual(fxTrack(moved,'brightness').map(k=>k.frame),[7,10]);
 assert.deepEqual(fxTrack(moved,'contrast').map(k=>k.frame),[0,10]);
 assert.equal(fxTrack(moved,'brightness')[0].curves.brightness.mode,'ease-out');
 assert.equal(moveFxKey(e,'brightness',0,100,0,0,10).keys[1].frame,9);
 const removed=removeFxKey(moved,'brightness',7);
 assert.equal(fxTrack(removed,'brightness').length,1);assert.equal(fxTrack(removed,'contrast').length,2);
 assert.equal(e.keys[0].frame,0);
});
test('unanimated sibling edits remain static and curve metadata survives edits and JSON',()=>{
 let e={...make(),keys:[{frame:0,params:{brightness:0},curves:{brightness:{mode:'ease-in'}}},{frame:10,params:{brightness:1}}]};
 e=editEffectParam(e,'contrast',1.6,5);
 assert.equal(e.keys.length,2);assert.equal(at(e,5).contrast,1.6);
 e=editEffectParam(e,'brightness',.2,0);assert.equal(e.keys[0].curves.brightness.mode,'ease-in');
 assert.deepEqual(JSON.parse(JSON.stringify(e)),e);
});
test('duplicate sparse keys merge independently and drop invalid values',()=>{
 const keys=canonicalFxKeys([{frame:0,params:{brightness:.2,contrast:1}},{frame:0,params:{brightness:.4,radius:NaN}},{frame:Infinity,params:{brightness:1}}]);
 assert.deepEqual(keys,[{frame:0,params:{brightness:.4,contrast:1}}]);
});
