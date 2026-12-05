import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/nativeFiles.ts'],bundle:true,format:'esm',write:false});
const {saveDocument}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
globalThis.location={origin:'https://appassets.androidplatform.net'};
function fakeHost(handler){
 const host={onmessage:null,postMessage(raw){const msg=JSON.parse(raw);queueMicrotask(()=>host.onmessage?.({data:JSON.stringify({id:msg.id,...handler(msg)})}))}};
 globalThis.window={FlintFiles:host,setTimeout,clearTimeout};
 return host;
}
test('Android document save transfers ordered bounded chunks and waits for finish',async()=>{
 const bytes=Uint8Array.from({length:300000},(_,i)=>i%251),messages=[],received=[];
 fakeHost(msg=>{messages.push(msg.op);if(msg.op==='begin')assert.equal(msg.size,bytes.length);if(msg.op==='chunk'){const data=Buffer.from(msg.data,'base64');assert.ok(data.length<=131072);received.push(data)}return {ok:true}});
 await saveDocument(new Blob([bytes]),'demo.mp4','video/mp4');
 assert.deepEqual(messages,['begin','chunk','chunk','chunk','finish']);
 assert.deepEqual(Buffer.concat(received),Buffer.from(bytes));
});
test('cancelled picker does not start file transfer',async()=>{
 const messages=[];fakeHost(msg=>{messages.push(msg.op);return {ok:false,error:'Save cancelled'}});
 await assert.rejects(saveDocument('test','x.flint','application/json'),/cancelled/);
 assert.deepEqual(messages,['begin']);
});
test('failed writes abort and subsequent saves can proceed',async()=>{
 let fail=true;const ops=[];fakeHost(msg=>{ops.push(msg.op);if(msg.op==='chunk'&&fail)return {ok:false,error:'write failed'};return {ok:true}});
 await assert.rejects(saveDocument('abc','x.flint','application/json'),/write failed/);
 assert.deepEqual(ops,['begin','chunk','abort']);fail=false;
 await saveDocument('xyz','x.flint','application/json');
 assert.deepEqual(ops.slice(3),['begin','chunk','finish']);
});
