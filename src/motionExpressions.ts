import {springDisplacement,inertiaDisplacement,gravityDisplacement} from './motionPhysics';
export const MOTION_PROPERTIES=['x','y','z','scale','rotation','opacity'] as const;
export type MotionProperty=typeof MOTION_PROPERTIES[number];
export type MotionDriver={id:string;enabled:boolean;kind:'oscillate'|'wiggle'|'link'|'lookAt'|'spring'|'inertia'|'gravity'|'bounce';property:MotionProperty;amplitude:number;frequency:number;phase:number;seed:number;targetId:string;sourceProperty:MotionProperty;multiplier:number;offset:number;velocity?:number;damping?:number;drag?:number;gravity?:number;floor?:number;restitution?:number;delay?:number};
export type MotionExpressions={loop:'none'|'cycle'|'pingpong';drivers:MotionDriver[]};
export type ExpressionPose={x:number;y:number;z:number;scale:number;rotation:number;opacity:number};
export const MAX_DRIVERS=8;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export function defaultDriver(kind:MotionDriver['kind'],id:string):MotionDriver{return{id,enabled:true,kind,property:kind==='lookAt'?'rotation':kind==='gravity'||kind==='bounce'?'y':'x',amplitude:30,frequency:kind==='spring'?2:1,phase:0,seed:1,targetId:'',sourceProperty:'x',multiplier:1,offset:0,velocity:kind==='inertia'?150:0,damping:.35,drag:2,gravity:980,floor:200,restitution:.55,delay:0}}
export function normalizeExpressions(value:unknown):MotionExpressions|undefined{
 if(!value||typeof value!=='object')return undefined;const p=value as Partial<MotionExpressions>,seen=new Set<string>();
 const drivers=Array.isArray(p.drivers)?p.drivers.slice(0,MAX_DRIVERS).flatMap(d=>{
 if(!d||typeof d.id!=='string'||seen.has(d.id)||!['oscillate','wiggle','link','lookAt','spring','inertia','gravity','bounce'].includes(d.kind))return [];seen.add(d.id);
 const base=defaultDriver(d.kind,d.id);
 return [{...base,enabled:d.enabled!==false,property:MOTION_PROPERTIES.includes(d.property)?d.property:base.property,sourceProperty:MOTION_PROPERTIES.includes(d.sourceProperty)?d.sourceProperty:'x',amplitude:clamp(finite(d.amplitude,30),-10000,10000),frequency:clamp(finite(d.frequency,1),0,30),phase:clamp(finite(d.phase,0),-36000,36000),seed:Math.round(clamp(finite(d.seed,1),0,2147483647)),targetId:typeof d.targetId==='string'?d.targetId:'',multiplier:clamp(finite(d.multiplier,1),-100,100),offset:clamp(finite(d.offset,0),-100000,100000),velocity:clamp(finite(d.velocity,base.velocity??0),-10000,10000),damping:clamp(finite(d.damping,.35),0,4),drag:clamp(finite(d.drag,2),0,30),gravity:clamp(finite(d.gravity,980),0,10000),floor:clamp(finite(d.floor,200),0,100000),restitution:clamp(finite(d.restitution,.55),0,.95),delay:clamp(finite(d.delay,0),0,600)}];
 }):[];
 return {loop:p.loop==='cycle'||p.loop==='pingpong'?p.loop:'none',drivers};
}
export const hasExpressions=(p?:MotionExpressions)=>!!p&&(p.loop!=='none'||p.drivers.some(d=>d.enabled));
export function loopFrame(frame:number,first:number,last:number,mode:MotionExpressions['loop']){
 if(mode==='none'||last<=first||frame<=last)return frame;
 const length=last-first,t=(frame-first)%(mode==='cycle'?length:2*length);
 return first+(mode==='pingpong'&&t>length?2*length-t:t);
}
function noise(i:number,seed:number){let h=Math.imul(i^seed,0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967295*2-1}
export function wiggle(t:number,seed:number){const i=Math.floor(t),f=t-i,s=f*f*(3-2*f);return noise(i,seed)*(1-s)+noise(i+1,seed)*s}
export function applyDrivers<T extends ExpressionPose>(base:T,drivers:MotionDriver[],seconds:number,target:(id:string)=>ExpressionPose|undefined,localOnly=false):T{
 let result={...base};
 for(const d of drivers.slice(0,MAX_DRIVERS)){
  if(!d.enabled)continue;const k=d.property;
  if(d.kind==='oscillate'||d.kind==='wiggle'){const t=seconds*d.frequency+d.phase/360;result[k]+=d.amplitude*(d.kind==='oscillate'?Math.sin(t*2*Math.PI):wiggle(t,d.seed))}
  else if(d.kind==='spring'||d.kind==='inertia'||d.kind==='gravity'||d.kind==='bounce'){
   const t=seconds-(d.delay??0);if(t<0)continue;
   const delta=d.kind==='spring'?springDisplacement(t,d.amplitude,d.velocity??0,d.frequency,d.damping??.35):d.kind==='inertia'?inertiaDisplacement(t,d.velocity??150,d.drag??2):gravityDisplacement(t,d.velocity??0,d.gravity??980,d.kind==='bounce'?d.floor??200:undefined,d.restitution??.55);
   if(Number.isFinite(delta))result[k]+=clamp(delta,-1000000,1000000);
  }
  else if(!localOnly){const q=target(d.targetId);if(!q)continue;
   if(d.kind==='lookAt'){const dx=q.x-result.x,dy=q.y-result.y;if(Math.hypot(dx,dy)>1e-8)result.rotation=Math.atan2(dy,dx)*180/Math.PI+d.offset}
   else result[k]=q[d.sourceProperty]*d.multiplier+d.offset;
  }
 }
 result.opacity=clamp(result.opacity,0,1);result.scale=clamp(result.scale,.001,100);
 return result;
}
