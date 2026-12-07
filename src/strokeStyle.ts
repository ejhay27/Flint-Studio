import {normalizeWidthProfile,type WidthProfile} from './strokeGeometry';
import {ease} from './groupMotion';
export type StrokeValues={width:number;dashOffset:number};
export type StrokeKey=StrokeValues&{frame:number};
export type StrokeStyle=StrokeValues&{cap:CanvasLineCap;join:CanvasLineJoin;miterLimit:number;dash:number[];paint:'solid'|'linear';colorA:string;colorB:string;angle:number;easing:string;keys:StrokeKey[];profile?:WidthProfile};
export const MAX_STROKE_KEYS=120;
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const num=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const color=(v:unknown,d:string)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
const values=(v:Partial<StrokeValues>,width=3):StrokeValues=>({width:clamp(num(v.width,width),0,256),dashOffset:clamp(num(v.dashOffset,0),-100000,100000)});
export function defaultStrokeStyle(width=3,fill='#ffffff'):StrokeStyle{return{...values({},width),cap:'butt',join:'miter',miterLimit:10,dash:[],paint:'solid',colorA:color(fill,'#ffffff'),colorB:'#93b5ff',angle:0,easing:'Linear',keys:[]}}
export function normalizeStrokeStyle(value:unknown,width=3,fill='#ffffff'):StrokeStyle|undefined{
 if(!value||typeof value!=='object')return undefined;
 const v=value as Partial<StrokeStyle>,base=defaultStrokeStyle(width,fill),keys=new Map<number,StrokeKey>();
 if(Array.isArray(v.keys))for(const k of v.keys.slice(0,MAX_STROKE_KEYS))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<=10000000)keys.set(k.frame,{frame:k.frame,...values(k,base.width)});
 const dash=Array.isArray(v.dash)?v.dash.slice(0,16).filter(n=>typeof n==='number'&&Number.isFinite(n)&&n>0).map(n=>clamp(n,.1,4096)):[];
 return {...base,...values(v,base.width),cap:v.cap==='round'||v.cap==='square'?v.cap:'butt',join:v.join==='round'||v.join==='bevel'?v.join:'miter',miterLimit:clamp(num(v.miterLimit,10),1,20),dash,profile:normalizeWidthProfile(v.profile),paint:v.paint==='linear'?'linear':'solid',colorA:color(v.colorA,base.colorA),colorB:color(v.colorB,base.colorB),angle:clamp(num(v.angle,0),-36000,36000),easing:['Linear','Ease in','Ease out','Ease in out'].includes(v.easing||'')?v.easing!:'Linear',keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)};
}
export function strokeAt(s:StrokeStyle,frame:number):StrokeValues{
 const k=s.keys;if(!k.length)return {width:s.width,dashOffset:s.dashOffset};
 if(frame<=k[0].frame)return k[0];const last=k[k.length-1];if(frame>=last.frame)return last;
 let lo=0,hi=k.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(k[m].frame<=frame)lo=m;else hi=m}
 const a=k[lo],b=k[hi],t=ease((frame-a.frame)/(b.frame-a.frame),s.easing);
 return {width:a.width+(b.width-a.width)*t,dashOffset:a.dashOffset+(b.dashOffset-a.dashOffset)*t};
}
export function setStrokeKey(s:StrokeStyle,frame:number,v:StrokeValues):StrokeStyle{
 if(!Number.isSafeInteger(frame))throw Error('Invalid stroke keyframe.');
 if(s.keys.length>=MAX_STROKE_KEYS&&!s.keys.some(k=>k.frame===frame))throw Error('Maximum 120 stroke keyframes per layer.');
 return {...s,keys:[...s.keys.filter(k=>k.frame!==frame),{frame,...values(v,s.width)}].sort((a,b)=>a.frame-b.frame)};
}
export function gradientEndpoints(angle:number){
 const a=angle*Math.PI/180,x=180*Math.cos(a),y=180*Math.sin(a);
 return {x1:-x,y1:-y,x2:x,y2:y};
}
