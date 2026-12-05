import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/browserUX.ts'],bundle:true,format:'esm',write:false});
const {findLayers,transitionOverlap,preferredTransitionPair,searchTransitions}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const layers=[{id:'a',kind:'video',name:'Intro',fileName:'recording.mp4',start:0,duration:90},{id:'b',kind:'image',name:'Photo',start:60,duration:60},{id:'c',kind:'audio',name:'Music',start:0,duration:120},{id:'d',kind:'text',name:'Title',start:150,duration:30}];
test('project browsing filters source names and actual composition layer kinds',()=>{
 assert.deepEqual(findLayers(layers,'','media').map(l=>l.id),['a','b','c']);
 assert.deepEqual(findLayers(layers,'Recording','all').map(l=>l.id),['a']);
 assert.deepEqual(findLayers(layers,'','text').map(l=>l.id),['d']);
 assert.deepEqual(findLayers(layers,'title','media'),[]);
});
test('transition validation requires real ordered visual overlap',()=>{
 assert.equal(transitionOverlap(layers[0],layers[1]),30);
 assert.equal(transitionOverlap(layers[1],layers[0]),0);
 assert.equal(transitionOverlap(layers[0],layers[0]),0);
 assert.equal(transitionOverlap(layers[2],layers[1]),0);
 assert.equal(transitionOverlap(layers[1],layers[3]),0);
 assert.deepEqual(preferredTransitionPair(layers,'c',60),{from:'a',to:'b'});
 assert.deepEqual(preferredTransitionPair(layers,'b',60),{from:'a',to:'b'});
});
test('transition search supports description terms and category filtering',()=>{
 const items=[{id:'fade',name:'Crossfade',category:'Basic',description:'Blend clip opacity'},{id:'zoom',name:'Zoom',category:'Motion',description:'Scale clip'}];
 assert.deepEqual(searchTransitions(items,'blend opacity','All').map(t=>t.id),['fade']);
 assert.deepEqual(searchTransitions(items,'clip','Motion').map(t=>t.id),['zoom']);
 assert.deepEqual(searchTransitions(items,'','VFX'),[]);
});
