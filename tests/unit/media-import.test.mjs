import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/mediaImport.ts'],bundle:true,format:'esm',write:false});
const {classifyMedia,rasterDimensions,validateRaster,importLimit}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('Android picker files without MIME are classified by extension',()=>{
 assert.equal(classifyMedia('photo.JPG',''),'image');assert.equal(classifyMedia('clip.mp4','application/octet-stream'),'video');assert.equal(classifyMedia('song.M4A',''),'audio');assert.equal(classifyMedia('bad.txt','text/plain'),undefined);
});
test('PNG and JPEG headers expose dimensions before expensive decoding',()=>{
 const png=new Uint8Array(24),v=new DataView(png.buffer);v.setUint32(0,0x89504e47);v.setUint32(4,0x0d0a1a0a);v.setUint32(12,0x49484452);v.setUint32(16,4000);v.setUint32(20,3000);
 assert.deepEqual(rasterDimensions(png),{width:4000,height:3000});assert.doesNotThrow(()=>validateRaster(4000,3000,true));assert.throws(()=>validateRaster(8000,6000,true),/16 megapixels/);
 const jpeg=Uint8Array.from([255,216,255,192,0,8,8,0,32,0,64,3]);assert.deepEqual(rasterDimensions(jpeg),{width:64,height:32});
 assert.equal(rasterDimensions(Uint8Array.from([255,216,255,192,0,255])),undefined);
});
test('mobile import limits reject oversized input before storing or decoding',()=>{
 assert.equal(importLimit('image',true),32*1024*1024);assert.equal(importLimit('video',true),256*1024*1024);assert.equal(importLimit('audio',true),48*1024*1024);
 assert.throws(()=>validateRaster(0,20,true),/invalid dimensions/);
});
