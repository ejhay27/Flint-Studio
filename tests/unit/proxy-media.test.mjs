import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/proxyMedia.ts'],bundle:true,format:'esm',write:false});
const {validateProxy,MAX_PROXY_BYTES}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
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
