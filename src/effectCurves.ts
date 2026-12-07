import type {EffectInstance} from './effects';
export type FxCurveMode='linear'|'hold'|'ease-in'|'ease-out'|'ease-in-out'|'bezier';
export type FxCurve={mode:FxCurveMode;handles?:[number,number,number,number]};
export type FxKey={frame:number;params:Record<string,number|string>;curves?:Record<string,FxCurve>};
export const FX_CURVE_MODES:FxCurveMode[]=['linear','hold','ease-in','ease-out','ease-in-out','bezier'];
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
export function normalizeFxCurve(value:unknown):FxCurve{
 const c=value as Partial<FxCurve>|null;
 if(!c||!FX_CURVE_MODES.includes(c.mode as FxCurveMode))return {mode:'linear'};
 if(c.mode!=='bezier')return {mode:c.mode!};
 const fallback=[.25,.1,.25,1],h=Array.isArray(c.handles)&&c.handles.length===4?c.handles:fallback;
 return {mode:'bezier',handles:h.map((v,i)=>typeof v==='number'&&Number.isFinite(v)?clamp(v):fallback[i]) as FxCurve['handles']};
}
export function fxEase(t:number,curve?:FxCurve){
 t=clamp(Number.isFinite(t)?t:0);if(t===0||t===1)return t;
 const c=normalizeFxCurve(curve);
 if(c.mode==='hold')return 0;
 if(c.mode==='ease-in')return t*t;
 if(c.mode==='ease-out')return 1-(1-t)*(1-t);
 if(c.mode==='ease-in-out')return t*t*(3-2*t);
 if(c.mode!=='bezier')return t;
 const [x1,y1,x2,y2]=c.handles!;
 const cubic=(u:number,a:number,b:number)=>3*(1-u)*(1-u)*u*a+3*(1-u)*u*u*b+u*u*u;
 let lo=0,hi=1;for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(cubic(mid,x1,x2)<t)lo=mid;else hi=mid;}
 return cubic((lo+hi)/2,y1,y2);
}
/** Merge duplicate frames without losing other parameter tracks. Last value wins per parameter. */
export function canonicalFxKeys(input:unknown):FxKey[]{
 if(!Array.isArray(input))return [];
 const merged=new Map<number,FxKey>();
 for(const k of input){
  if(!k||!Number.isFinite(k.frame)||!k.params||typeof k.params!=='object')continue;
  const prior=merged.get(k.frame),params={...prior?.params},curves={...prior?.curves};
  for(const [key,value] of Object.entries(k.params)){
   if(typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value)))continue;
   params[key]=value;if(k.curves?.[key])curves[key]=normalizeFxCurve(k.curves[key]);else delete curves[key];
  }
  if(Object.keys(params).length)merged.set(k.frame,{frame:k.frame,params,...(Object.keys(curves).length?{curves}:{})});
 }
 return [...merged.values()].sort((a,b)=>a.frame-b.frame);
}
export const fxTrack=(e:EffectInstance,key:string)=>canonicalFxKeys(e.keys).filter(k=>k.params[key]!==undefined);
export function setFxCurve(e:EffectInstance,key:string,frame:number,curve:FxCurve):EffectInstance{
 const keys=canonicalFxKeys(e.keys);
 if(!keys.some(k=>k.frame===frame&&k.params[key]!==undefined))return e;
 return {...e,keys:keys.map(k=>k.frame!==frame?k:{...k,curves:{...k.curves,[key]:normalizeFxCurve(curve)}})};
}
export function removeFxKey(e:EffectInstance,key:string,frame:number):EffectInstance{
 if(!fxTrack(e,key).some(k=>k.frame===frame))return e;
 const keys=canonicalFxKeys(e.keys).flatMap(k=>{
  if(k.frame!==frame)return [k];
  const params={...k.params},curves={...k.curves};delete params[key];delete curves[key];
  return Object.keys(params).length?[{frame:k.frame,params,...(Object.keys(curves).length?{curves}:{})}]:[];
 });
 return {...e,keys};
}
export function moveFxKey(e:EffectInstance,key:string,from:number,to:number,value:number|string,start:number,end:number):EffectInstance{
 if(!Number.isFinite(to)||!Number.isFinite(start)||!Number.isFinite(end)||end<start||typeof value==='number'&&!Number.isFinite(value))return e;
 const track=fxTrack(e,key),i=track.findIndex(k=>k.frame===from);if(i<0)return e;
 const lower=Math.max(start,i>0?track[i-1].frame+1:start),upper=Math.min(end,i+1<track.length?track[i+1].frame-1:end);
 if(lower>upper)return e;
 const frame=clamp(Math.round(to),lower,upper),source=track[i];
 if(frame===from&&value===source.params[key])return e;
 const keys=canonicalFxKeys(removeFxKey(e,key,from).keys),existing=keys.find(k=>k.frame===frame);
 const curves={...existing?.curves};if(source.curves?.[key])curves[key]=source.curves[key];
 const next={frame,params:{...existing?.params,[key]:value},...(Object.keys(curves).length?{curves}:{})};
 return {...e,keys:[...keys.filter(k=>k.frame!==frame),next].sort((a,b)=>a.frame-b.frame)};
}
