import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/fxProfiling.ts','src/effects.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {fxSampleCost,estimateFxStack,FxProfiler}=await load('fxProfiling.js');
const {EFFECTS,createEffect}=await load('effects.js');
test('all catalog effects have finite positive estimated costs',()=>{
 assert.equal(EFFECTS.length,150);
 for(const d of EFFECTS)assert.ok(Number.isFinite(fxSampleCost(d.shader))&&fxSampleCost(d.shader)>0,d.id);
});
test('blur estimates adapt to preview scale but not export scale',()=>{
 assert.ok(fxSampleCost(115,.4,false)<fxSampleCost(115,1,false));
 assert.equal(fxSampleCost(115,.4,true),fxSampleCost(115,1,true));
});
test('stack estimates exclude disabled and unknown effects and report capacity truncation',()=>{
 const e=createEffect('directional-blur');
 const stack=[{...e,enabled:false},{...e,type:'unknown'},...Array.from({length:17},()=>({...e}))];
 const result=estimateFxStack(stack);
 assert.equal(result.count,16);assert.equal(result.truncated,1);assert.equal(result.level,'heavy');
 assert.equal(estimateFxStack([]).level,'light');
});
test('profiler aggregates actual submissions and bypasses and resets each frame',()=>{
 const p=new FxProfiler();p.begin();
 p.record(115,1,2,100,50,1,false);p.record(115,1,1,100,50,1,false);p.record(86,0,.1,100,50,1,false);
 const rows=p.snapshot();assert.equal(rows[0].shader,115);assert.equal(rows[0].passes,2);assert.equal(rows[0].calls,2);assert.equal(rows[0].cpuMs,3);assert.equal(rows[0].estimatedReads,2*5000*fxSampleCost(115));assert.equal(rows[1].skipped,1);assert.equal(rows[1].estimatedReads,0);
 rows[0].passes=99;assert.equal(p.snapshot()[0].passes,2);p.begin();assert.deepEqual(p.snapshot(),[]);
});
