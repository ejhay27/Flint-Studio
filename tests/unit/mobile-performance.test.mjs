import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/mobilePerformance.ts'],bundle:true,format:'esm',write:false});
const {previewTick,previewBackingSize,keepDecodedMedia,previewCompositionScale}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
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
