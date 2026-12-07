import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/audioMeterMath.ts','src/audioProduction.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith('/'+f)).text).toString('base64'));
const {measureChannel,amplitudeDb,meterPosition,eqFrequency,eqPosition}=await load('audioMeterMath.js');
const {eqBands,normalizeRack,defaultRack}=await load('audioProduction.js');
test('float meters retain peaks above full scale and report RMS independently',()=>{
 const level=measureChannel([0,.5,-.5,1.25]);
 assert.ok(level.clipped);assert.ok(level.peakDb>0);assert.ok(Math.abs(level.rmsDb-20*Math.log10(Math.sqrt(2.0625/4)))<1e-9);
 assert.deepEqual(measureChannel([0,NaN,Infinity]),{peakDb:-90,rmsDb:-90,clipped:false});
 assert.equal(amplitudeDb(1),0);assert.equal(meterPosition(3),1);assert.equal(meterPosition(-60),0);
});
test('legacy racks retain original frequency and Q defaults',()=>{
 const p=normalizeRack({enabled:true,low:3,lowMid:2,highMid:-2,high:4});
 assert.deepEqual(eqBands(p,48000).map(b=>[b.type,b.frequency,b.gain,b.Q]),[['lowshelf',120,3,.85],['peaking',400,2,.85],['peaking',2500,-2,.85],['highshelf',8000,4,.85]]);
 assert.deepEqual(eqBands(defaultRack(),44100),[]);
 assert.deepEqual(eqBands({...p,enabled:false},44100),[]);
});
test('adjustable frequencies and Q are bounded, with filters below Nyquist',()=>{
 const p=normalizeRack({lowHz:0,lowMidHz:Infinity,highMidHz:8000,highHz:90000,lowMidQ:-2,highMidQ:99,highpass:100,highMid:6,high:3});
 assert.equal(p.lowHz,30);assert.equal(p.lowMidHz,400);assert.equal(p.lowMidQ,.2);assert.equal(p.highMidQ,8);
 const bands=eqBands(p,16000);assert.equal(bands[0].type,'highpass');assert.equal(bands[1].frequency,7200);assert.equal(bands[2].frequency,7200);
});
test('log-frequency coordinate conversion round-trips across audible range',()=>{
 for(const f of [20,100,400,1000,8000,20000])assert.ok(Math.abs(eqFrequency(eqPosition(f))-f)<1e-8);
});
