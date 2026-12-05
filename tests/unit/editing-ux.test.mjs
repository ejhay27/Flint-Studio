import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/editingUX.ts'],bundle:true,format:'esm',write:false});
const {rulerStep,visibleRulerTicks,boundedKeyFrame,graphValue}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('adaptive ruler spacing remains readable and only creates visible labels',()=>{
 for(const px of [1.6,4,16])assert.ok(rulerStep(30,px)*px>=72);
 const ticks=visibleRulerTicks(108000,30,4,180000,390);
 assert.ok(ticks.length<20);assert.ok(ticks.every(t=>t.frame*4>=179800&&t.frame*4<=180600));
});
test('keyframe editing cannot cross neighbors or exceed clip duration',()=>{
 assert.equal(boundedKeyFrame([0,10,20],1,30,0,29),19);
 assert.equal(boundedKeyFrame([0,10,20],1,-5,0,29),1);
 assert.equal(boundedKeyFrame([0,10,20],2,90,0,29),29);
 assert.equal(graphValue('opacity',2),1);assert.equal(graphValue('scale',-5),.001);
 assert.equal(graphValue('fov',300),179);
});
