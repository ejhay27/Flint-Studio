import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/proxyGenerator.ts'],bundle:true,format:'esm',write:false});
const {proxyDimensions,PROXY_PRESETS,MAX_GENERATION_SECONDS}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('landscape and portrait proxies preserve aspect with even encoder dimensions',()=>{
 for(const p of PROXY_PRESETS){
  assert.deepEqual(proxyDimensions(3840,2160,p),{width:Math.floor(p*16/9/2)*2,height:p});
  assert.deepEqual(proxyDimensions(2160,3840,p),{width:p,height:Math.floor(p*16/9/2)*2});
 }
});
test('proxy scaling avoids upscaling or excessive long edges',()=>{
 assert.throws(()=>proxyDimensions(640,360,720));
 assert.throws(()=>proxyDimensions(0,2160,480));
 assert.throws(()=>proxyDimensions(3840,2160,1080));
 const p=proxyDimensions(3840,1600,480);
 assert.ok(Math.max(p.width,p.height)<=854);
 assert.equal(p.width%2,0);assert.equal(p.height%2,0);
 assert.equal(MAX_GENERATION_SECONDS,60);
});
