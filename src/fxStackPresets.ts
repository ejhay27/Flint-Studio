import {EFFECTS,type EffectInstance} from './effects';
import {canonicalFxKeys} from './effectCurves';
export type FxTiming='fit'|'seconds'|'frames';
export type FxStack={effects:EffectInstance[];duration:number;fps:number;relative:boolean};
export type FxPreset=FxStack&{id:string;name:string};
export const MAX_FX_PRESETS=64,MAX_FX_PRESET_BYTES=2*1024*1024;
const positive=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)&&n>0?n:fallback;
export function captureFxStack(effects:EffectInstance[],start:number,duration:number,fps:number):FxStack{
 return {relative:true,duration:positive(duration,1),fps:positive(fps,30),effects:effects.map(e=>({...structuredClone(e),keys:canonicalFxKeys(e.keys).map(k=>({...k,frame:k.frame-start}))}))};
}
/** Preserve fractional frames during rescaling: rounding would destroy dense key tracks. */
export function remapFxStack(stack:FxStack,start:number,duration:number,fps:number,timing:FxTiming,uid:()=>string):EffectInstance[]{
 const factor=!stack.relative?1:timing==='fit'?Math.max(0,duration-1)/Math.max(1,stack.duration-1):timing==='seconds'?positive(fps,30)/positive(stack.fps,30):1;
 return stack.effects.map(e=>({...structuredClone(e),uid:uid(),keys:canonicalFxKeys(canonicalFxKeys(e.keys).map(k=>({...k,frame:stack.relative?start+k.frame*factor:k.frame})))}));
}
export function normalizeFxStack(input:unknown):FxStack|null{
 if(!input||typeof input!=='object')return null;
 const v=input as Partial<FxStack>;
 if(!Array.isArray(v.effects)||!v.effects.length||v.effects.length>16)return null;
 const effects:EffectInstance[]=[];
 for(const e of v.effects){
  const d=EFFECTS.find(d=>d.id===e?.type);if(!d||!e.params||typeof e.params!=='object')return null;
  const clean=(params:Record<string,unknown>,defaults:boolean)=>{
   const out:Record<string,number|string>={};
   for(const p of d.params){const value=params[p.key];if(typeof value==='number'&&Number.isFinite(value)&&p.type!=='color')out[p.key]=Math.max(p.min??-1e6,Math.min(p.max??1e6,value));else if(p.type==='color'&&typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))out[p.key]=value;else if(defaults)out[p.key]=p.initial;}
   if(d.id==='grade-lut'&&defaults&&typeof params.lut==='string'&&params.lut.length<=2000000){out.lut=params.lut;if(typeof params.lutName==='string')out.lutName=params.lutName.slice(0,160)}
   return out;
  };
  const keys=canonicalFxKeys(e.keys).slice(0,4096).map(k=>({...k,params:clean(k.params,false)}));
  effects.push({uid:typeof e.uid==='string'?e.uid.slice(0,80):d.id,type:d.id,enabled:e.enabled!==false,params:clean(e.params,true),keys:canonicalFxKeys(keys)});
 }
 return {effects,relative:v.relative===true,duration:positive(v.duration,1),fps:positive(v.fps,30)};
}
export function normalizeFxPresets(input:unknown):FxPreset[]{
 if(!Array.isArray(input))return [];
 const result:FxPreset[]=[],seen=new Set<string>();
 for(const v of input.slice(0,MAX_FX_PRESETS)){
  if(!v||typeof v.id!=='string'||!v.id||seen.has(v.id)||typeof v.name!=='string'||!v.name.trim())continue;
  const stack=normalizeFxStack(v);if(!stack)continue;
  const preset={...stack,id:v.id.slice(0,100),name:v.name.trim().slice(0,80)};
  if(seen.has(preset.id))continue;seen.add(preset.id);result.push(preset);
 }
 return result;
}
export function fxPresetStorage(presets:FxPreset[]){
 if(presets.length>MAX_FX_PRESETS)throw Error('Preset library is full (64 presets).');
 const json=JSON.stringify(presets);if(new TextEncoder().encode(json).length>MAX_FX_PRESET_BYTES)throw Error('Preset library exceeds 2 MiB. Remove unused presets or embedded LUTs.');
 return json;
}
export function validateFxApply(stack:FxStack,kind:string,existing:EffectInstance[],replace:boolean){
 if((replace?0:existing.length)+stack.effects.length>16)return 'Stack exceeds the 16 available effect slots.';
 if(stack.effects.some(e=>!EFFECTS.some(d=>d.id===e.type&&d.kinds.includes(kind))))return 'Stack contains effects incompatible with this layer.';
 return null;
}
