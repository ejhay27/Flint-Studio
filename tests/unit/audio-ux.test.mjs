import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/audioUX.ts'],bundle:true,format:'esm',write:false});
const {waveformWindow}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('waveform matches trimmed clip source offset and duration',()=>{
 const peaks=[.1,.2,.3,.4,.5,.6,.7,.8];
 assert.deepEqual(waveformWindow(peaks,8,60,120,30,4),[.3,.4,.5,.6]);
 assert.deepEqual(waveformWindow(peaks,8,180,120,30,4),[.7,.8,0,0]);
});
test('waveform is bounded, rejects unavailable data and clamps malformed peaks',()=>{
 assert.deepEqual(waveformWindow([],8,0,30,30),[]);
 assert.deepEqual(waveformWindow([2,-1,NaN,0.5],4,0,120,30,4),[1,0,0,.5]);
 assert.equal(waveformWindow([1],1,0,30,30,1000).length,256);
});
