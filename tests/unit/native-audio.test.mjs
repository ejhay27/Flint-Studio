import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/audio.ts'],bundle:true,format:'esm',write:false});
const {pcm16Stereo,renderMixdownWindow}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('PCM16 is stereo, interleaved, little endian, clipped and finite',()=>{
 const left=Float32Array.of(-1,.5,2,NaN),right=Float32Array.of(1,-.5,-2,Infinity);
 const buffer={length:4,numberOfChannels:2,getChannelData:c=>c?right:left};
 const bytes=pcm16Stereo(buffer),v=new DataView(bytes.buffer);
 assert.deepEqual(Array.from({length:8},(_,i)=>v.getInt16(i*2,true)),[-32768,32767,16384,-16384,32767,-32768,0,0]);
 assert.deepEqual([...pcm16Stereo(buffer,1,1)],[0,64,0,192]);
 assert.throws(()=>pcm16Stereo(buffer,3,2),/Invalid PCM/);
});
test('mono duplication and empty slices remain deterministic',()=>{
 const mono={length:1,numberOfChannels:1,getChannelData:()=>Float32Array.of(-1)};
 assert.deepEqual([...pcm16Stereo(mono)],[0,128,0,128]);assert.equal(pcm16Stereo(mono,1,0).length,0);
});
test('audio window rejects oversized and nonintegral requests before allocation',async()=>{
 await assert.rejects(renderMixdownWindow([],new Map(),30,0,480001),/Invalid audio mix window/);
 await assert.rejects(renderMixdownWindow([],new Map(),30,.5,1),/Invalid audio mix window/);
});
