import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/transitionPresets.ts','src/transitionTiming.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {captureTransitionPreset,normalizeTransitionPreset,normalizeTransitionPresets,remapTransitionPreset}=await load('transitionPresets.js');
const {transitionIntensityAt}=await load('transitionTiming.js');
const t={uid:'a',from:'x',to:'y',type:'crossfade',start:20,duration:11,intensity:1,direction:-1,easing:'Linear',enabled:true,curve:{mode:'bezier',handles:[.2,.1,.8,.9]},keys:[{frame:20,intensity:0},{frame:25,intensity:1},{frame:30,intensity:2}]};
test('copy captures relative intensity keys and deep copies custom easing',()=>{
 const p=captureTransitionPreset(t,'Animated');
 assert.deepEqual(p.keys.map(k=>k.frame),[0,5,10]);assert.deepEqual(p.curve,t.curve);assert.equal(p.direction,-1);
 p.curve.handles[0]=.9;assert.equal(t.curve.handles[0],.2);
});
test('pasting at a shorter overlap fits animation and preserves endpoints',()=>{
 const p=captureTransitionPreset(t),out={...t,start:100,duration:5,...remapTransitionPreset(p,100,5)};
 assert.deepEqual(out.keys.map(k=>k.frame),[100,102,104]);assert.equal(transitionIntensityAt(out,100),0);assert.equal(transitionIntensityAt(out,103),1.5);assert.equal(transitionIntensityAt(out,104),2);
});
test('single-frame overlap deterministically takes the final intensity',()=>{
 const p=captureTransitionPreset(t),out=remapTransitionPreset(p,100,1);
 assert.deepEqual(out.keys,[{frame:100,intensity:2}]);
});
test('capture of trimmed transition samples visible boundary values',()=>{
 const p=captureTransitionPreset({...t,duration:6});assert.deepEqual(p.keys,[{frame:0,intensity:0},{frame:5,intensity:1}]);
});
test('preset import validates types, ranges, colors, curves and duplicate names',()=>{
 assert.equal(normalizeTransitionPreset({type:'unknown'}),null);
 const p=normalizeTransitionPreset({type:'crossfade',name:' Test ',duration:5,intensity:99,direction:0,easing:'bad',color:'bad',keys:[{frame:0,intensity:-1},{frame:4,intensity:4},{frame:10,intensity:1}]});
 assert.equal(p.name,'Test');assert.equal(p.intensity,2);assert.equal(p.direction,1);assert.equal(p.color,'#000000');assert.equal(p.easing,'Ease in out');assert.deepEqual(p.keys,[{frame:0,intensity:0},{frame:4,intensity:2}]);
 assert.equal(normalizeTransitionPresets([p,{...p,name:'TEST'},null,{type:'bad'}]).length,1);
});
