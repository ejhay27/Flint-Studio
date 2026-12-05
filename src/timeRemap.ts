import type {FlowQuality} from './opticalFlow';
/** Explicit source-time keys, in composition-frame units. Each key is absolute
 * source time, and output keys are relative to the untrimmed clip clock. */
export type TimeKey={frame:number;source:number;easing:'linear'|'smooth'|'hold'};
export type TimeRemap={keys:TimeKey[];sampling:'nearest'|'blend'|'flow';sourceFps:number;flowQuality?:FlowQuality};
export const MAX_TIME_KEYS=128;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function normalizeTimeRemap(v:unknown):TimeRemap|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<TimeRemap>,map=new Map<number,TimeKey>();
 if(Array.isArray(p.keys))for(const k of p.keys.slice(0,MAX_TIME_KEYS))if(k&&Number.isFinite(k.frame)&&Number.isFinite(k.source))map.set(clamp(k.frame,0,1e8),{frame:clamp(k.frame,0,1e8),source:clamp(k.source,0,1e9),easing:k.easing==='hold'||k.easing==='smooth'?k.easing:'linear'});
 if(!map.size)return undefined;
 return {keys:[...map.values()].sort((a,b)=>a.frame-b.frame),sampling:p.sampling==='flow'?'flow':p.sampling==='blend'?'blend':'nearest',...(p.sampling==='flow'?{flowQuality:p.flowQuality==='fast'||p.flowQuality==='high'?p.flowQuality:'balanced' as const}:{}),sourceFps:typeof p.sourceFps==='number'&&Number.isFinite(p.sourceFps)?clamp(p.sourceFps,1,240):30};
}
export function remapSource(t:TimeRemap,frame:number):number{
 const keys=t.keys;if(frame<=keys[0].frame)return keys[0].source;const last=keys[keys.length-1];if(frame>=last.frame)return last.source;
 let lo=0,hi=keys.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(keys[m].frame<=frame)lo=m;else hi=m}
 const a=keys[lo],b=keys[hi],raw=(frame-a.frame)/(b.frame-a.frame),u=a.easing==='hold'?0:a.easing==='smooth'?raw*raw*(3-2*raw):raw;return a.source+(b.source-a.source)*u;
}
export function setTimeKey(t:TimeRemap,key:TimeKey):TimeRemap{
 if(t.keys.length>=MAX_TIME_KEYS&&!t.keys.some(k=>k.frame===key.frame))throw Error('Maximum 128 source-time keys.');
 return normalizeTimeRemap({...t,keys:[...t.keys.filter(k=>k.frame!==key.frame),key]})!;
}
/** For constant-frame-rate sources, return neighboring sample centers. */
export function blendSamples(seconds:number,sourceFps:number,maxSeconds=Infinity){
 const fps=clamp(Number.isFinite(sourceFps)?sourceFps:30,1,240),time=clamp(seconds,0,maxSeconds),index=time*fps,lo=Math.floor(index+1e-8),mix=clamp(index-lo,0,1);
 const a=Math.min(maxSeconds,lo/fps),b=Math.min(maxSeconds,(lo+1)/fps);return {a,b,mix:b-a<1e-8||mix<1e-6?0:mix};
}
