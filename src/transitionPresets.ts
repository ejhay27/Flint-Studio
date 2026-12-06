import {TRANSITIONS,type TransitionInstance} from './transitions';
import {normalizeFxCurve,type FxCurve} from './effectCurves';
import {transitionIntensityAt} from './transitionTiming';
type IntensityKey={frame:number;intensity:number};
export type TransitionPreset={name:string;type:string;duration:number;intensity:number;direction:number;easing:string;color?:string;curve?:FxCurve;keys?:IntensityKey[]};
const known=new Set(TRANSITIONS.map(t=>t.id)),easings=new Set(['Linear','Ease in','Ease out','Ease in out','Bounce','Spring','Elastic']);
const bounded=(v:unknown,fallback:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeTransitionPreset(input:unknown):TransitionPreset|null{
 if(!input||typeof input!=='object')return null;
 const v=input as Partial<TransitionPreset>;
 if(typeof v.type!=='string'||!known.has(v.type))return null;
 const duration=Math.round(bounded(v.duration,12,1,100000)),name=typeof v.name==='string'&&v.name.trim()?v.name.trim().slice(0,80):TRANSITIONS.find(t=>t.id===v.type)!.name;
 const keys=Array.isArray(v.keys)?[...new Map(v.keys.slice(0,4096).filter(k=>k&&Number.isFinite(k.frame)&&Number.isFinite(k.intensity)&&k.frame>=0&&k.frame<=duration-1).map(k=>[k.frame,{frame:k.frame,intensity:bounded(k.intensity,1,0,2)}])).values()].sort((a,b)=>a.frame-b.frame):[];
 return {name,type:v.type,duration,intensity:bounded(v.intensity,1,0,2),direction:v.direction!==undefined&&v.direction<0?-1:1,easing:typeof v.easing==='string'&&easings.has(v.easing)?v.easing:'Ease in out',color:typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color)?v.color:'#000000',...(v.curve?{curve:normalizeFxCurve(v.curve)}:{}),...(keys.length?{keys}:{})};
}
export function captureTransitionPreset(t:TransitionInstance,name?:string):TransitionPreset{
 const start=t.start,end=start+Math.max(0,t.duration-1),frames=Array.isArray(t.keys)&&t.keys.length?[...new Set([start,end,...t.keys.filter(k=>Number.isFinite(k.frame)&&k.frame>=start&&k.frame<=end).map(k=>k.frame)])].sort((a,b)=>a-b):[];
 return normalizeTransitionPreset({name,type:t.type,duration:t.duration,intensity:t.intensity,direction:t.direction,easing:t.easing,color:t.color,curve:t.curve,keys:frames.map(frame=>({frame:frame-start,intensity:transitionIntensityAt(t,frame)}))})!;
}
export function remapTransitionPreset(p:TransitionPreset,start:number,duration:number):Partial<TransitionInstance>{
 const factor=Math.max(0,duration-1)/Math.max(1,p.duration-1);
 const keys=[...new Map((p.keys||[]).map(k=>{const frame=start+k.frame*factor;return [frame,{frame,intensity:k.intensity}]})).values()];
 return {intensity:p.intensity,direction:p.direction,easing:p.easing,color:p.color,curve:p.curve?normalizeFxCurve(p.curve):undefined,keys};
}
export function normalizeTransitionPresets(input:unknown):TransitionPreset[]{
 if(!Array.isArray(input))return [];
 const result:TransitionPreset[]=[],seen=new Set<string>();
 for(const item of input.slice(0,160)){const p=normalizeTransitionPreset(item);if(!p)continue;const key=p.type+'\u0000'+p.name.toLowerCase();if(seen.has(key))continue;seen.add(key);result.push(p);if(result.length>=80)break}
 return result;
}
