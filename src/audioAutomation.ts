/** Shared, finite audio automation evaluated in composition-frame coordinates. */
import type {MixLayer,AudioKeyframe} from './audio';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const finite=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
export function normalizeAudioKeys(input:unknown):AudioKeyframe[]{
 if(!Array.isArray(input))return [];
 const keys=new Map<number,AudioKeyframe>();
 for(const k of input){if(!k||!Number.isFinite(k.frame)||!Number.isFinite(k.volume))continue;const old=keys.get(k.frame);keys.set(k.frame,{frame:k.frame,volume:clamp(k.volume,0,2),...(Number.isFinite(k.pan)?{pan:clamp(k.pan,-1,1)}:old?.pan!==undefined?{pan:old.pan}:{})})}
 return [...keys.values()].sort((a,b)=>a.frame-b.frame);
}
function evaluate(keys:AudioKeyframe[],frame:number,prop:'volume'|'pan',fallback:number){
 const track=keys;
 if(!track.length)return fallback;
 if(frame<=track[0].frame)return track[0][prop]!;
 if(frame>=track[track.length-1].frame)return track[track.length-1][prop]!;
 let lo=0,hi=track.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(track[m].frame<=frame)lo=m;else hi=m}
 const a=track[lo],b=track[hi],t=(frame-a.frame)/(b.frame-a.frame);return a[prop]!+(b[prop]!-a[prop]!)*t;
}
export function makeAudioSampler(layer:MixLayer){
 const keys=normalizeAudioKeys(layer.audioKeys),panKeys=keys.filter(k=>k.pan!==undefined),start=finite(layer.start,0),duration=Math.max(0,finite(layer.duration,0)),fadeIn=Math.max(0,finite(layer.fadeIn,0)),fadeOut=Math.max(0,finite(layer.fadeOut,0));
 const volume=clamp(finite(layer.volume,1),0,2),pan=clamp(finite(layer.pan,0),-1,1);
 return (frame:number)=>{
  const f=finite(frame,start),local=f-start;let gain=evaluate(keys,f,'volume',volume);
  if(fadeIn>0)gain*=clamp(local/fadeIn,0,1);
  if(fadeOut>0)gain*=clamp((duration-local)/fadeOut,0,1);
  return {gain:clamp(gain,0,2),pan:clamp(evaluate(panKeys,f,'pan',pan),-1,1)};
 };
}
/** Include every actual key and fade boundary, with a clip-anchored 24 Hz grid
 * only across fades where multiplication can make the gain curve nonlinear.
 * Sample partial windows from the same global piecewise-linear envelope. */
export function audioAutomationPoints(layer:MixLayer,fps:number,from:number,to:number){
 if(![fps,from,to].every(Number.isFinite)||fps<=0||to<from)return [];
 const start=finite(layer.start,0),end=start+Math.max(0,finite(layer.duration,0)),step=fps/24;
 const knots=new Set<number>([start,end,...normalizeAudioKeys(layer.audioKeys).map(k=>k.frame)]);
 const fadeIn=Math.max(0,finite(layer.fadeIn,0)),fadeOut=Math.max(0,finite(layer.fadeOut,0));
 for(const [a,b] of [[start,Math.min(end,start+fadeIn)],[Math.max(start,end-fadeOut),end]]){
  if(b<=a)continue;knots.add(a);knots.add(b);
  const first=Math.max(0,Math.floor((Math.max(a,from-step)-start)/step)),last=Math.ceil((Math.min(b,to+step)-start)/step);
  for(let i=first;i<=last;i++){const f=start+i*step;if(f>a&&f<b)knots.add(f)}
 }
 const sorted=[...knots].sort((a,b)=>a-b),sample=makeAudioSampler(layer);
 const at=(f:number)=>{let lo=0,hi=sorted.length;while(lo<hi){const m=(lo+hi)>>1;if(sorted[m]<f)lo=m+1;else hi=m}const i=lo;if(i>=sorted.length||i===0||sorted[i]===f)return sample(f);const a=sorted[i-1],b=sorted[i],x=sample(a),y=sample(b),t=(f-a)/(b-a);return {gain:x.gain+(y.gain-x.gain)*t,pan:x.pan+(y.pan-x.pan)*t}};
 return [...new Set([from,...sorted.filter(k=>k>from&&k<to),to])].map(frame=>({frame,...at(frame)}));
}
