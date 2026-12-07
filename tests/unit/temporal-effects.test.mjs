import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/temporalEffects.ts'],bundle:true,format:'esm',write:false});
const {TemporalHistory,temporalDimensions,isTemporalShader,TEMPORAL_EFFECTS,temporalVector}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const tick=(frame,revision='project',session='preview',step=1)=>({frame,revision,session,step});
test('previous history advances once per sequential frame, not on duplicate draws',()=>{
 let id=0;const h=new TemporalHistory(1000,()=>({id:++id}),()=>{});
 h.begin(tick(0));let e=h.get('a',2,2);assert.equal(e.hasPrevious,false);const current=e.current;h.end();
 h.begin(tick(1));e=h.get('a',2,2);assert.equal(e.hasPrevious,true);assert.equal(e.previous,current);const next=e.current;h.end();
 h.begin(tick(1));e=h.get('a',2,2);assert.equal(e.previous,current);assert.equal(e.current,next);h.end();
 h.begin(tick(2));e=h.get('a',2,2);assert.equal(e.previous,next);h.end();
});
test('seek, reverse, project edit and export transition invalidate history',()=>{
 let disposed=0;const h=new TemporalHistory(1000,()=>({}),()=>disposed++);
 for(const t of [tick(0),tick(4),tick(3),tick(4,'edited'),tick(4,'edited','export'),tick(4,'edited','export',.5)]){
  h.begin(t);assert.equal(h.get('a',2,2).hasPrevious,false);h.end();
 }
 assert.equal(disposed,10);h.clear();assert.equal(disposed,12);assert.equal(h.bytes,0);
});
test('memory and count budgets are bounded and unused slots released',()=>{
 const h=new TemporalHistory(64,()=>({}),()=>{},2);
 h.begin(tick(0));assert.ok(h.get('a',2,2));assert.ok(h.get('b',2,2));assert.equal(h.get('c',2,2),null);assert.equal(h.bytes,64);h.end();
 h.begin(tick(1));h.get('a',2,2);h.end();assert.equal(h.size,1);assert.equal(h.bytes,32);
 assert.deepEqual(temporalDimensions(3840,2160),[960,540]);assert.deepEqual(temporalDimensions(320,180),[320,180]);
});
test('temporal definitions and parameters remain bounded',()=>{
 assert.equal(TEMPORAL_EFFECTS.length,4);
 for(const d of TEMPORAL_EFFECTS){assert.ok(isTemporalShader(d.shader));const v=temporalVector({type:d.id},{strength:100,threshold:NaN});assert.ok(v.every(Number.isFinite));assert.equal(v[0],d.params[0].max)}
 assert.equal(isTemporalShader(85),false);
});
