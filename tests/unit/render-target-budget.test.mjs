import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/renderTargetBudget.ts'],bundle:true,format:'esm',write:false});
const {MiB,targetBudget,estimateTargetBytes,planTargetSize}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const plain={matte:false,effects:false,motion:false,temporal:false,depth:0};
test('unused matte and effects attachments save twelve bytes per pixel',()=>{
 assert.equal(estimateTargetBytes(1920,1080,plain),1920*1080*20);
 assert.equal(estimateTargetBytes(1920,1080,{...plain,matte:true,effects:true})-estimateTargetBytes(1920,1080,plain),1920*1080*12);
});
test('preview fits complex nested scenes and retains a separate temporal reserve',()=>{
 const needs={matte:true,effects:true,motion:true,temporal:true,depth:3},budget=targetBudget(true,false),reserve=16*MiB;
 const plan=planTargetSize(3840,2160,1,4096,budget,needs,reserve,false);
 assert.ok(plan);assert.ok(plan.bytes+reserve<=budget);assert.ok(plan.scale<1);
 assert.ok(Math.abs(plan.width/plan.height-16/9)<.01);
});
test('export never silently reduces resolution; desktop and mobile use separate caps',()=>{
 const needs={...plain,effects:true,matte:true,depth:3};
 assert.equal(planTargetSize(3840,2160,1,4096,targetBudget(true,true),needs,0,true),null);
 const desktop=planTargetSize(3840,2160,1,4096,targetBudget(false,true),needs,0,true);
 assert.deepEqual([desktop.width,desktop.height],[3840,2160]);
 assert.equal(planTargetSize(5000,2160,1,4096,targetBudget(false,true),plain,0,true),null);
});
test('invalid dimensions and group depths are rejected',()=>{
 assert.equal(planTargetSize(NaN,100,1,4096,64*MiB,plain,0,false),null);
 assert.equal(planTargetSize(100,100,1,4096,64*MiB,{...plain,depth:4},0,false),null);
});
