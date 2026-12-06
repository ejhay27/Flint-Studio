import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/mobilePerformance.ts'],bundle:true,format:'esm',write:false});
const {previewTick,previewBackingSize,keepDecodedMedia,previewCompositionScale,initialAdaptive,adaptiveStep,thermalPreviewLimit,capAdaptiveQuality,resetAdaptiveSamples}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('preview clock maintains time across uneven display intervals',()=>{
 let carry=0,frames=0;
 for(const ms of [15,25,45,15,100,200,100,200,150,150]){const result=previewTick(ms,30,carry);carry=result.carryMs;frames+=result.frames;}
 assert.ok(Math.abs(frames+carry/(1000/30)-30)<1e-7);
 assert.ok(Math.abs(previewTick(5000,60,0).frames+previewTick(5000,60,0).carryMs/(1000/60)-15)<1e-8);
});
test('mobile balanced preview is bounded without altering composition dimensions',()=>{
 assert.deepEqual(previewBackingSize(2560,1440,3,'Half',true),{ratio:.5,width:1280,height:720});
 assert.deepEqual(previewBackingSize(800,450,3,'Full',true),{ratio:1.5,width:1200,height:675});
 assert.deepEqual(previewBackingSize(800,450,3,'Full',false),{ratio:2,width:1600,height:900});
});
test('distant idle visual media can be released while selected and audio remain resident',()=>{
 assert.equal(keepDecodedMedia('video',100,100,30,30,false),false);
 assert.equal(keepDecodedMedia('video',100,100,50,30,false),true);
 assert.equal(keepDecodedMedia('video',100,100,300,30,false),false);
 assert.equal(keepDecodedMedia('video',100,100,300,30,true),true);
 assert.equal(keepDecodedMedia('audio',100,100,300,30,false),true);
});

test('mobile composition preview scales down large projects but never changes export scale',()=>{
 assert.equal(previewCompositionScale(3840,2160,'Half',true,false),1/3);
 assert.equal(previewCompositionScale(3840,2160,'Half',true,true),1);
 assert.equal(previewCompositionScale(1920,1080,'Full',true,false),1);
 assert.equal(previewCompositionScale(1920,1080,'Half',false,false),.75);
});

test('sustained skipped preview frames lower quality even with cheap CPU submission',()=>{
 let state=initialAdaptive(false);
 for(let i=0;i<12;i++)state=adaptiveStep(state,2,30,i*67,1);
 assert.equal(state.quality,'Half');
 assert.equal(adaptiveStep(state,2,30,1000,3).quality,'Half');
});
test('one congested frame does not force a quality change',()=>{
 let state=initialAdaptive(false);
 for(let i=0;i<30;i++)state=adaptiveStep(state,2,30,i*34);
 state=adaptiveStep(state,2,30,1100,2);
 assert.equal(state.quality,'Full');
});
test('Android thermal limits are conservative and never raise quality',()=>{
 assert.deepEqual([undefined,-1,0,1,2,3,4,5,6,7].map(thermalPreviewLimit),
 ['Full','Full','Full','Full','Half','Draft','Draft','Draft','Draft','Full']);
 assert.equal(capAdaptiveQuality('Draft','Half'),'Draft');
 let state=adaptiveStep(initialAdaptive(false),2,30,100,0,'Draft');
 assert.equal(state.quality,'Draft');
 for(let i=0;i<180;i++)state=adaptiveStep(state,2,30,200+i*34,0,'Draft');
 assert.equal(state.quality,'Draft');
 state=resetAdaptiveSamples(state,7000);
 assert.equal(state.fast,0);
 for(let i=0;i<119;i++)state=adaptiveStep(state,2,30,7001+i*34);
 assert.equal(state.quality,'Draft');
 state=adaptiveStep(state,2,30,11200);
 assert.equal(state.quality,'Half');
});
test('bad measurements are ignored and export stays unscaled at any quality',()=>{
 const state=initialAdaptive(true);
 assert.equal(adaptiveStep(state,2,NaN,100),state);
 assert.equal(adaptiveStep(state,Infinity,30,100),state);
 for(const quality of ['Draft','Half','Full'])assert.equal(previewCompositionScale(7680,4320,quality,true,true),1);
});
