import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/proxyMedia.ts'],bundle:true,format:'esm',write:false});
const {validateProxy,MAX_PROXY_BYTES,summarizeProxyCache,removeProjectProxies}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const original={width:3840,height:2160,duration:20};
const proxy={width:1280,height:720,duration:20};
test('valid smaller proxy passes metadata validation',()=>{
 assert.doesNotThrow(()=>validateProxy(original,proxy,1024,1000000));
 assert.doesNotThrow(()=>validateProxy({width:2160,height:3840,duration:20},{width:720,height:1280,duration:20},1024,1000000));
});
test('invalid, oversized, larger or equal source files are rejected',()=>{
 for(const size of [0,-1,NaN,MAX_PROXY_BYTES+1,1000000]){
  assert.throws(()=>validateProxy(original,proxy,size,1000000));
 }
 assert.throws(()=>validateProxy(original,{...proxy,width:1920,height:1080},1024,1000000));
 assert.throws(()=>validateProxy(original,{...proxy,width:0},1024,1000000));
 assert.throws(()=>validateProxy(original,{...proxy,duration:Infinity},1024,1000000));
});
test('proxy aspect ratio and duration must match the original',()=>{
 assert.throws(()=>validateProxy(original,{...proxy,width:640},1024,1000000),/aspect ratio/);
 assert.throws(()=>validateProxy(original,{...proxy,duration:20.2},1024,1000000),/duration/);
 assert.doesNotThrow(()=>validateProxy(original,{...proxy,duration:20.05},1024,1000000));
});

test('proxy storage reports global and project totals separately',()=>{
 const records=[{mediaId:'a',size:100},{mediaId:'b',size:200},{mediaId:'c',size:50}];
 assert.deepEqual(summarizeProxyCache(records,new Set(['a','c','missing'])),{count:3,bytes:350,projectCount:2,projectBytes:150});
 assert.deepEqual(summarizeProxyCache(records,new Set()),{count:3,bytes:350,projectCount:0,projectBytes:0});
});
test('invalid cache sizes are ignored',()=>{
 assert.deepEqual(summarizeProxyCache([{mediaId:'a',size:NaN},{mediaId:'b',size:-1}],new Set(['a','b'])),{count:0,bytes:0,projectCount:0,projectBytes:0});
});
test('empty or invalid removal selection does not open a database',async()=>{
 assert.equal(await removeProjectProxies([]),0);
 assert.equal(await removeProjectProxies(['','a'.repeat(257)]),0);
});
