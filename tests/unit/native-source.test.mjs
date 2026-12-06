import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/nativeSource.ts'],bundle:true,format:'esm',write:false});
const {decodeNativeSource}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
globalThis.location={origin:'https://appassets.androidplatform.net'};
function fake(handler){const h={onmessage:null,postMessage(raw){const m=JSON.parse(raw);queueMicrotask(()=>h.onmessage?.({data:JSON.stringify({id:m.id,...handler(m)})}))}};globalThis.window={FlintSource:h};}
test('native preview transfers source in bounded chunks and returns exact RGBA with decoded time',async()=>{
 const source=Uint8Array.from({length:150000},(_,i)=>i%251),received=[],ops=[],rgba=Uint8Array.from({length:256*256*4},(_,i)=>i%255);
 fake(m=>{ops.push(m.op);if(m.op==='chunk'){const b=Buffer.from(m.data,'base64');assert.ok(b.length<=131072);received.push(b)}if(m.op==='decode')return {ok:true,width:256,height:256,length:rgba.length,timestampUs:500001,rotation:90,codec:'test'};if(m.op==='read')return {ok:true,data:Buffer.from(rgba.subarray(m.offset,m.offset+131072)).toString('base64')};return {ok:true}});
 const r=await decodeNativeSource(new Blob([source]),500000,640);
 assert.deepEqual(Buffer.concat(received),Buffer.from(source));assert.deepEqual([...r.data],[...rgba]);assert.equal(r.timestampUs,500001);assert.equal(r.rotation,90);
 assert.deepEqual(ops,['begin','chunk','chunk','decode','read','read','release']);
});
test('stale timestamp or incomplete frame cannot be presented as decoded result',async()=>{
 const ops=[];fake(m=>{ops.push(m.op);if(m.op==='decode')return {ok:true,width:16,height:16,length:1024,timestampUs:1};return {ok:true}});
 await assert.rejects(decodeNativeSource(new Blob(['source']),2),/Invalid native decoded frame/);
 assert.equal(ops.at(-1),'release');
});
