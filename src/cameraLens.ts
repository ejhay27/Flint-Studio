export type LensValues={focalLength:number;aperture:number;focusDistance:number;distortion:number;blurRadius:number};
export type LensKey=LensValues&{frame:number};
export type CameraLens=LensValues&{enabled:boolean;sensorHeight:number;blades:number;anamorphic:number;keys:LensKey[];easing:'linear'|'smooth'|'hold';aimTarget:string;focusTarget:string;shake:'none'|'handheld'|'drift';shakeAmount:number;shakeFrequency:number;seed:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const num=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export const defaultLens=(height=1080):CameraLens=>({enabled:true,sensorHeight:24,focalLength:29,aperture:2.8,focusDistance:height/(2*Math.tan(Math.PI/8)),distortion:0,blurRadius:16,blades:7,anamorphic:1,keys:[],easing:'smooth',aimTarget:'',focusTarget:'',shake:'none',shakeAmount:3,shakeFrequency:1.5,seed:1});
export function lensValues(v:Partial<LensValues>,base:LensValues):LensValues{return{focalLength:clamp(num(v.focalLength,base.focalLength),8,300),aperture:clamp(num(v.aperture,base.aperture),.7,32),focusDistance:clamp(num(v.focusDistance,base.focusDistance),.1,50000),distortion:clamp(num(v.distortion,base.distortion),-.5,.5),blurRadius:clamp(num(v.blurRadius,base.blurRadius),0,32)}}
export function normalizeCameraLens(v:unknown):CameraLens|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<CameraLens>,d=defaultLens(),base=lensValues(p,d),map=new Map<number,LensKey>();
 if(Array.isArray(p.keys))for(const k of p.keys.slice(0,240))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<1e7)map.set(k.frame,{frame:k.frame,...lensValues(k,base)});
 return {...d,...base,enabled:p.enabled!==false,sensorHeight:clamp(num(p.sensorHeight,24),4,70),blades:clamp(Math.round(num(p.blades,7)),3,12),anamorphic:clamp(num(p.anamorphic,1),.5,2),keys:[...map.values()].sort((a,b)=>a.frame-b.frame),easing:p.easing==='linear'||p.easing==='hold'?p.easing:'smooth',aimTarget:typeof p.aimTarget==='string'?p.aimTarget:'',focusTarget:typeof p.focusTarget==='string'?p.focusTarget:'',shake:p.shake==='handheld'||p.shake==='drift'?p.shake:'none',shakeAmount:clamp(num(p.shakeAmount,3),0,100),shakeFrequency:clamp(num(p.shakeFrequency,1.5),0,15),seed:clamp(Math.round(num(p.seed,1)),0,1e9)};
}
export function lensAt(p:CameraLens,frame:number):LensValues{
 const keys=p.keys;if(!keys.length)return lensValues(p,p);if(frame<=keys[0].frame)return lensValues(keys[0],p);if(frame>=keys[keys.length-1].frame)return lensValues(keys[keys.length-1],p);
 let i=0;while(i<keys.length-2&&frame>=keys[i+1].frame)i++;const a=keys[i],b=keys[i+1],t=(frame-a.frame)/(b.frame-a.frame),u=p.easing==='hold'?0:p.easing==='smooth'?t*t*(3-2*t):t;
 return lensValues({focalLength:a.focalLength+(b.focalLength-a.focalLength)*u,aperture:a.aperture+(b.aperture-a.aperture)*u,focusDistance:a.focusDistance+(b.focusDistance-a.focusDistance)*u,distortion:a.distortion+(b.distortion-a.distortion)*u,blurRadius:a.blurRadius+(b.blurRadius-a.blurRadius)*u},p);
}
export function setLensKey(p:CameraLens,frame:number,patch:Partial<LensValues>):CameraLens{
 if(!Number.isSafeInteger(frame))throw Error('Invalid lens key frame');if(p.keys.length>=240&&!p.keys.some(k=>k.frame===frame))throw Error('Maximum 240 lens keys.');
 return {...p,keys:[...p.keys.filter(k=>k.frame!==frame),{frame,...lensValues({...lensAt(p,frame),...patch},p)}].sort((a,b)=>a.frame-b.frame)};
}
export const verticalFov=(sensorHeight:number,focalLength:number)=>clamp(2*Math.atan(sensorHeight/(2*focalLength))*180/Math.PI,5,150);
/** Artist-scaled circle of confusion; depth units are scene units, not meters. */
export function physicalDof(p:CameraLens,v:LensValues,focus=v.focusDistance){
 return {focusDistance:clamp(focus,.1,50000),focusRange:clamp(focus*.35*v.aperture/2.8*29/v.focalLength,1,50000),blurRadius:clamp(v.blurRadius*2.8/v.aperture,0,32),blades:p.blades,anamorphic:p.anamorphic};
}
export function cameraShake(p:CameraLens,seconds:number){
 if(p.shake==='none'||p.shakeAmount===0)return{x:0,y:0,z:0,pitch:0,yaw:0,roll:0};
 const t=seconds*p.shakeFrequency*2*Math.PI,s=p.seed*.123,a=p.shakeAmount,drift=p.shake==='drift'?.2:1;
 const n=(k:number)=>.65*Math.sin(t*drift*(1+k*.17)+s+k*2.1)+.35*Math.sin(t*drift*(2.31+k*.09)+s*.7+k);
 return{x:n(1)*a,y:n(2)*a,z:n(3)*a*.2,pitch:n(4)*a*.1,yaw:n(5)*a*.1,roll:n(6)*a*.08};
}
export function shiftLens(p:CameraLens|undefined,delta:number){return p?{...p,keys:p.keys.map(k=>({...k,frame:k.frame+delta}))}:undefined}
