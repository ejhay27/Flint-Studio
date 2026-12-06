import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/proxyJobQueue.ts'],bundle:true,format:'esm',write:false});
const {ProxyJobQueue,MAX_PENDING_PROXY_JOBS}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const input=(id)=>({mediaId:id,name:id,preset:480});
function setup(){
 const calls=[];let stop=()=>{};
 const queue=new ProxyJobQueue((id,preset,progress)=>new Promise((resolve,reject)=>{
  calls.push({id,preset,progress,resolve:()=>resolve({mediaId:id}),reject});
  stop=()=>reject(Error('Proxy generation cancelled'));
 }),()=>stop());
 return {queue,calls};
}
test('jobs execute sequentially with deduplication and monotonic progress',async()=>{
 const {queue,calls}=setup();
 assert.equal(queue.enqueue([input('a'),input('a'),input('b')]),2);
 assert.deepEqual(calls.map(c=>c.id),['a']);
 calls[0].progress(.5);calls[0].progress(.2);
 assert.equal(queue.snapshot()[0].progress,.5);
 calls[0].resolve();await tick();
 assert.deepEqual(calls.map(c=>c.id),['a','b']);
 calls[1].resolve();await tick();
 assert.deepEqual(queue.snapshot().map(j=>j.status),['complete','complete']);
});
test('cancelling queued jobs and blocking the editor prevents further starts',async()=>{
 const {queue,calls}=setup();queue.enqueue(['a','b','c'].map(input));
 queue.cancel(queue.snapshot()[1].id);queue.setBlocked(true);await tick();
 assert.deepEqual(calls.map(c=>c.id),['a']);
 assert.ok(queue.snapshot().every(j=>j.status==='cancelled'));
 assert.throws(()=>queue.enqueue([input('d')]));
 queue.setBlocked(false);assert.equal(queue.enqueue([input('d')]),1);calls[1].resolve();await tick();
});
test('failures do not stall remaining jobs and may be retried',async()=>{
 const {queue,calls}=setup();queue.enqueue([input('a'),input('b')]);
 calls[0].reject(Error('Codec unavailable'));await tick();
 assert.equal(queue.snapshot()[0].status,'failed');
 assert.equal(calls[1].id,'b');calls[1].resolve();await tick();
 assert.equal(queue.enqueue([input('a')]),1);calls[2].resolve();await tick();
 queue.clearFinished();assert.equal(queue.snapshot().length,0);
});
test('queue bounds pending jobs and allows final attachment to complete',async()=>{
 const {queue,calls}=setup();
 assert.equal(queue.enqueue(Array.from({length:100},(_,i)=>input(String(i)))),MAX_PENDING_PROXY_JOBS);
 calls[0].progress(.95);queue.cancelAll();calls[0].resolve();await tick();
 assert.equal(calls.length,1);assert.equal(queue.snapshot()[0].status,'complete');
 assert.ok(queue.snapshot().slice(1).every(j=>j.status==='cancelled'));
});
