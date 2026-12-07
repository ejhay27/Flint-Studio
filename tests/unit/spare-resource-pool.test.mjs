import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/spareResourcePool.ts'],bundle:true,format:'esm',write:false});
const {SpareResourcePool,targetKey,targetBytes}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('spare targets reuse only exact compatible attachments',()=>{
 const disposed=[],pool=new SpareResourcePool(100,4,v=>disposed.push(v));
 const a=pool.acquire(targetKey(2,2,true,false),()=>({id:'a'}));
 pool.retire(targetKey(2,2,true,false),a,32);
 const b=pool.acquire(targetKey(2,2,true,true),()=>({id:'b'}));
 assert.notEqual(a,b);assert.equal(pool.bytes,32);
 assert.equal(pool.acquire(targetKey(2,2,true,false),()=>{throw Error('unexpected allocation')}),a);
 assert.equal(pool.bytes,0);assert.equal(pool.allocations,2);assert.equal(pool.reuses,1);assert.deepEqual(disposed,[]);
});
test('pool evicts oldest retired targets by byte and entry budgets',()=>{
 const disposed=[],pool=new SpareResourcePool(10,2,v=>disposed.push(v));
 pool.retire('a',1,4);pool.retire('b',2,4);pool.retire('c',3,4);
 assert.deepEqual(disposed,[1]);assert.equal(pool.bytes,8);
 pool.retire('huge',4,12);assert.deepEqual(disposed,[1,4]);
 pool.clear();assert.deepEqual(disposed,[1,4,2,3]);assert.equal(pool.size,0);assert.equal(pool.bytes,0);
 assert.equal(pool.evictions,4);
});
test('simultaneous active targets never alias or count toward idle budget',()=>{
 const pool=new SpareResourcePool(64,4,()=>{});
 const a=pool.acquire('same',()=>({})),b=pool.acquire('same',()=>({}));
 assert.notEqual(a,b);pool.retire('same',a,16);pool.retire('same',a,16);
 assert.equal(pool.size,1);assert.equal(pool.acquire('same',()=>({})),a);
 assert.equal(pool.size,0);assert.equal(pool.acquire('same',()=>({}))===b,false);
});
test('attachment estimate includes depth storage',()=>{
 assert.equal(targetBytes(1280,720,false),3686400);
 assert.equal(targetBytes(1280,720,true),7372800);
 assert.notEqual(targetKey(1280,720,true,false),targetKey(1280,720,true,true));
 assert.notEqual(targetKey(1280,720,false,false),targetKey(720,1280,false,false));
});
