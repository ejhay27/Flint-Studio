import {eqBands,type AudioRack} from './audioProduction';
export const amplitudeDb=(value:number)=>Number.isFinite(value)&&value>0?Math.max(-90,20*Math.log10(value)):-90;
export function measureChannel(samples:ArrayLike<number>){
 let peak=0,sum=0,clipped=false;
 for(let i=0;i<samples.length;i++){const x=Number.isFinite(samples[i])?samples[i]:0,v=Math.abs(x);peak=Math.max(peak,v);sum+=x*x;if(v>=1)clipped=true}
 return {peakDb:amplitudeDb(peak),rmsDb:amplitudeDb(Math.sqrt(sum/Math.max(1,samples.length))),clipped};
}
export const meterPosition=(db:number)=>Math.max(0,Math.min(1,(db+60)/60));
export const eqFrequency=(x:number)=>20*Math.pow(1000,Math.max(0,Math.min(1,x)));
export const eqPosition=(hz:number)=>Math.max(0,Math.min(1,Math.log(Math.max(20,hz)/20)/Math.log(1000)));
let eqContext:OfflineAudioContext|undefined;
/** Web Audio's own biquad response, not an approximation of the filter. */
export function eqResponse(rack:AudioRack|undefined,sampleRate=44100,count=128){
 if(!eqContext||eqContext.sampleRate!==sampleRate)eqContext=new OfflineAudioContext(1,1,sampleRate);
 const ctx=eqContext,frequencies=Float32Array.from({length:count},(_,i)=>Math.min(ctx.sampleRate*.499,eqFrequency(i/Math.max(1,count-1))));
 const gain=new Float32Array(count),mag=new Float32Array(count),phase=new Float32Array(count);
 for(const b of eqBands(rack,ctx.sampleRate)){
  const f=ctx.createBiquadFilter();f.type=b.type;f.frequency.value=b.frequency;f.gain.value=b.gain;f.Q.value=b.Q;
  f.getFrequencyResponse(frequencies,mag,phase);
  for(let i=0;i<count;i++)gain[i]+=amplitudeDb(mag[i]);
 }
 return Array.from(gain);
}
