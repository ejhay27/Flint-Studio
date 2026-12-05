import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/nativeVideo.ts'],bundle:true,format:'esm',write:false});
const {openNativeVideo,nativeVideoAvailable}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
globalThis.location={origin:'https://appassets.androidplatform.net'};
const settings={width:256,height:256,fps:30,count:1,bitrate:1000000,name:'demo.mp4'};
function fake(handler){
 const host={onmessage:null,postMessage(raw){const m=JSON.parse(raw);queueMicrotask(()=>host.onmessage?.({data:JSON.stringify({id:m.id,...handler(m)})}))}};
 globalThis.window={FlintVideo:host};return host;
}
test('native video streams exact bottom-up RGBA bytes, frame indices and explicit finish',async()=>{
 const ops=[],chunks=[];fake(m=>{ops.push(m.op);if(m.op==='chunk'){const bytes=Buffer.from(m.data,'base64');assert.ok(bytes.length<=131072);chunks.push(bytes)}if(m.op==='frame')assert.equal(m.index,0);return {ok:true,detail:'test-avc'}});
 assert.equal(nativeVideoAvailable(),true);
 const s=await openNativeVideo(settings),data=Uint8Array.from({length:256*256*4},(_,i)=>i%251);
 assert.equal(s.codec,'test-avc');await s.frame({width:256,height:256,data},0,()=>false);await s.finish();await s.dispose();
 assert.deepEqual(ops,['begin','chunk','chunk','frame','finish']);assert.deepEqual(Buffer.concat(chunks),Buffer.from(data));
});
test('abort releases session without committing an incomplete frame',async()=>{
 const ops=[];fake(m=>{ops.push(m.op);return {ok:true}});
 const s=await openNativeVideo(settings);
 await assert.rejects(s.frame({width:256,height:256,data:new Uint8Array(256*256*4)},0,()=>true),/cancelled/);await s.dispose();
 assert.deepEqual(ops,['begin','abort']);
});
test('unsupported native configuration leaves a subsequent export available',async()=>{
 fake(()=>({ok:false,error:'No compatible encoder'}));await assert.rejects(openNativeVideo(settings),/No compatible/);
 fake(()=>({ok:true}));const s=await openNativeVideo(settings);await s.dispose();
});

test('AAC PCM must finish with the exact sample count before video and mux finalization',async()=>{
 const ops=[],received=[];fake(m=>{ops.push(m.op);if(m.op==='audioChunk')received.push(Buffer.from(m.data,'base64'));return {ok:true}});
 const s=await openNativeVideo({...settings,audioSamples:4});
 const frame={width:256,height:256,data:new Uint8Array(256*256*4)};
 try{
  await assert.rejects(s.frame(frame,0,()=>false),/Invalid/);
  await s.audio(Uint8Array.from([1,2,3,4,5,6,7,8]),()=>false);
  await assert.rejects(s.finishAudio(),/Incomplete/);
  await assert.rejects(s.audio(new Uint8Array(12),()=>false),/Invalid PCM/);
  await s.audio(Uint8Array.from([9,10,11,12,13,14,15,16]),()=>false);
  await s.finishAudio();await s.frame(frame,0,()=>false);await s.finish();
  assert.deepEqual(ops,['begin','audioChunk','audioChunk','audioFinish','chunk','chunk','frame','finish']);
  assert.deepEqual([...Buffer.concat(received)],Array.from({length:16},(_,i)=>i+1));
 }finally{await s.dispose()}
});

test('negotiated binary frames use bounded packets with request ID and stream kind',async()=>{
 const received=[],ops=[];
 const host={onmessage:null,postMessage(raw){
  let id;
  if(typeof raw==='string'){const m=JSON.parse(raw);id=m.id;ops.push(m.op)}
  else{
   assert.ok(raw instanceof ArrayBuffer);
   assert.ok(raw.byteLength<=524288+8);
   const header=new DataView(raw);
   id=String(header.getUint32(0,true));const kind=header.getUint32(4,true);
   received.push({kind,data:Buffer.from(raw.slice(8))});ops.push('binary');
  }
  queueMicrotask(()=>host.onmessage?.({data:JSON.stringify({id,ok:true,binary:true})}));
 }};
 globalThis.window={FlintVideo:host};
 const s=await openNativeVideo({...settings,width:512,height:512,audioSamples:4});
 try{
  assert.equal(s.transport,'binary');
  const pcm=Uint8Array.from({length:16},(_,i)=>i);
  await s.audio(pcm,()=>false);await s.finishAudio();
  const pixels=Uint8Array.from({length:512*512*4},(_,i)=>i%251);
  await s.frame({width:512,height:512,data:pixels},0,()=>false);await s.finish();
  assert.deepEqual(ops,['begin','binary','audioFinish','binary','binary','frame','finish']);
  assert.deepEqual(received.map(r=>r.kind),[2,1,1]);
  assert.deepEqual(received[0].data,Buffer.from(pcm));
  assert.deepEqual(Buffer.concat(received.slice(1).map(r=>r.data)),Buffer.from(pixels));
 }finally{await s.dispose()}
});
