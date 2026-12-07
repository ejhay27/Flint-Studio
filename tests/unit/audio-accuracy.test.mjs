import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/audio.ts','src/audioAutomation.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {computePeaks,audioGainAt,audioPanAt}=await load('audio.js');
const {normalizeAudioKeys,audioAutomationPoints}=await load('audioAutomation.js');
const buffer=(...channels)=>({length:channels[0].length,numberOfChannels:channels.length,getChannelData:c=>channels[c]});
test('waveforms capture every transient, the last sample and true source amplitude',()=>{
 const a=new Float32Array(10003),b=new Float32Array(10003);a[117]=.5;b[10002]=-.75;
 const peaks=computePeaks(buffer(a,b),9);assert.equal(peaks[0],.5);assert.equal(peaks[8],.75);assert.equal(Math.max(...peaks),.75);
 assert.deepEqual(computePeaks(buffer(new Float32Array(4)),8),Array(8).fill(0));
});
test('duplicate and malformed automation keys are normalized and pan is independent',()=>{
 const keys=normalizeAudioKeys([{frame:0,volume:1,pan:-1},{frame:5,volume:.5},{frame:10,volume:1,pan:1},{frame:5,volume:.75},{frame:NaN,volume:1}]);
 assert.deepEqual(keys,[{frame:0,volume:1,pan:-1},{frame:5,volume:.75},{frame:10,volume:1,pan:1}]);
 const l={id:'a',start:0,duration:20,audioKeys:keys};assert.equal(audioPanAt(l,5),0);assert.equal(audioGainAt(l,5),.75);
 assert.equal(audioGainAt({...l,audioKeys:[],volume:NaN},0),1);
});
test('long clip schedules retain closely spaced fractional keys and fade edges',()=>{
 const l={id:'a',start:100,duration:30000,fadeIn:7,fadeOut:11,audioKeys:[{frame:100,volume:1},{frame:15000,volume:0},{frame:15000.5,volume:1}]};
 const points=audioAutomationPoints(l,30,100,30100);
 for(const f of [100,107,15000,15000.5,30089,30100])assert.ok(points.some(k=>k.frame===f),String(f));
 assert.equal(points[0].gain,0);assert.equal(points.at(-1).gain,0);assert.ok(points.length<100);
});
test('partial windows sample the same global envelope as a full render',()=>{
 const l={id:'a',start:10,duration:90,fadeIn:60,fadeOut:60,audioKeys:[{frame:10,volume:.1,pan:-1},{frame:100,volume:1.6,pan:1}]};
 const full=audioAutomationPoints(l,30,10,100),part=audioAutomationPoints(l,30,23.37,81.11);
 const at=f=>{const j=full.findIndex(k=>k.frame>=f);if(j===0||full[j].frame===f)return full[j];const a=full[j-1],b=full[j],t=(f-a.frame)/(b.frame-a.frame);return {gain:a.gain+(b.gain-a.gain)*t,pan:a.pan+(b.pan-a.pan)*t}};
 for(const p of part){const expected=at(p.frame);assert.ok(Math.abs(p.gain-expected.gain)<1e-9);assert.ok(Math.abs(p.pan-expected.pan)<1e-9)}
});
