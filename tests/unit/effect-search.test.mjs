import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/effectSearch.ts'],bundle:true,format:'esm',write:false});
const {filterEffects}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const effects=[
 {id:'blur',name:'Gaussian Blur',category:'Blur',description:'Soft smoothing',params:[{label:'Radius'}],kinds:['image','video']},
 {id:'glow',name:'Glow',category:'Lighting',description:'Bright region bloom',params:[{label:'Strength'}],kinds:['image','text']},
 {id:'wave',name:'Wave Warp',category:'Distortion',description:'Animated displacement',params:[{label:'Frequency'}],kinds:['video']}
];
const ids=rows=>rows.map(f=>f.id);
test('effect search matches multiple terms across name, category and parameters',()=>{
 assert.deepEqual(ids(filterEffects(effects,'soft radius','All',[],[])),['blur']);
 assert.deepEqual(ids(filterEffects(effects,'LIGHT bloom','All',[],[])),['glow']);
 assert.deepEqual(filterEffects(effects,'missing','All',[],[]),[]);
});
test('collections, selected layer compatibility and recent order compose without duplicates',()=>{
 assert.deepEqual(ids(filterEffects(effects,'','Recent',[],['wave','blur','glow'],'video',true)),['wave','blur']);
 assert.deepEqual(ids(filterEffects(effects,'','Favorites',['wave','glow'],[],'image',true)),['glow']);
 assert.deepEqual(ids(filterEffects(effects,'','Blur',[],[],'text',false)),['blur']);
 assert.deepEqual(ids(filterEffects(effects,'','Blur',[],[],'text',true)),[]);
});
