import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/transitionCompositing.ts'],bundle:true,format:'esm',write:false});
const {mixTransitionContributions,canPairCrossfade}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('opaque midpoint retains full alpha and equal linear color contributions',()=>{
 assert.deepEqual(mixTransitionContributions([.5,0,0,.5],[0,0,.5,.5]),[.5,0,.5,1]);
});
test('transparent clips retain weighted coverage and avoid black contamination',()=>{
 assert.deepEqual(mixTransitionContributions([.25,0,0,.25],[0,0,.5,.5]),[1/3,0,2/3,.75]);
 assert.deepEqual(mixTransitionContributions([0,0,0,0],[0,0,0,0]),[0,0,0,0]);
 assert.deepEqual(mixTransitionContributions([1,0,0,1],[0,0,0,0]),[1,0,0,1]);
});
test('paired crossfade only accepts compatible simple adjacent layer candidates',()=>{
 const a={type:'layer',crossfadePair:'t',blend:'normal'},b={...a};
 assert.equal(canPairCrossfade(a,b),true);
 for(const patch of [{crossfadePair:'other'},{mask:{}},{matte:{}},{pin:{}},{blend:'screen'},{effects:{count:1}},{motionSamples:[{}]},{sourceOnly:true},{opacity:.5},{displacement:{enabled:true}},{type:'group'}])assert.equal(canPairCrossfade(a,{...b,...patch}),false);
 assert.equal(canPairCrossfade(a,b,true),false);assert.equal(canPairCrossfade(a,undefined),false);
});
