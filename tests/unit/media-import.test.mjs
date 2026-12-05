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

test('WebP extended, lossless and lossy headers are checked before decoding',()=>{
 const make=(tag,size)=>{const b=new Uint8Array(30),v=new DataView(b.buffer);
  b.set(Buffer.from('RIFF'),0);v.setUint32(4,22,true);b.set(Buffer.from('WEBP'+tag),8);v.setUint32(16,size,true);return [b,v]};
 const [x]=make('VP8X',10);x.set([0x3f,0x1f,0,0x6f,0x17,0],24);
 assert.deepEqual(rasterDimensions(x),{width:8000,height:6000});
 assert.throws(()=>validateRaster(rasterDimensions(x).width,rasterDimensions(x).height,true),/16 megapixels/);
 const [l,lv]=make('VP8L',5);l[20]=0x2f;lv.setUint32(21,63|(31<<14),true);
 assert.deepEqual(rasterDimensions(l),{width:64,height:32});
 const [p,pv]=make('VP8 ',10);p.set([0x9d,1,0x2a],23);pv.setUint16(26,0x8040,true);pv.setUint16(28,32,true);
 assert.deepEqual(rasterDimensions(p),{width:64,height:32});
 assert.equal(rasterDimensions(p.subarray(0,29)),undefined);
 assert.equal(rasterDimensions(x.subarray(0,29)),undefined);
 assert.equal(rasterDimensions(l.subarray(0,24)),undefined);
});
test('BMP dimensions include top-down images and reject excessive pixel counts',()=>{
 const b=new Uint8Array(54),v=new DataView(b.buffer);b.set([0x42,0x4d]);v.setUint32(14,40,true);
 v.setInt32(18,7000,true);v.setInt32(22,-5000,true);
 assert.deepEqual(rasterDimensions(b),{width:7000,height:5000});
 assert.throws(()=>validateRaster(7000,5000,true),/16 megapixels/);
 v.setInt32(18,-1,true);assert.throws(()=>validateRaster(rasterDimensions(b).width,rasterDimensions(b).height,true),/invalid dimensions/);
 v.setUint32(14,12,true);v.setUint16(18,64,true);v.setUint16(20,32,true);
 assert.deepEqual(rasterDimensions(b),{width:64,height:32});
 assert.equal(rasterDimensions(b.subarray(0,21)),undefined);
});
