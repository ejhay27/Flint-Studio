import type {Point} from './vectorNodes';
export type MotionProgressKey={frame:number;progress:number};
export type MotionPath={enabled:boolean;points:[Point,Point,Point,Point];autoOrient:boolean;constantSpeed:boolean;rotationOffset:number;easing:string;keys:MotionProgressKey[]};
export const MAX_MOTION_KEYS=120;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export function defaultMotionPath():MotionPath{return{enabled:true,points:[{x:0,y:0},{x:100,y:-160},{x:220,y:160},{x:320,y:0}],autoOrient:false,constantSpeed:true,rotationOffset:0,easing:'Linear',keys:[]}}
export function normalizeMotionPath(v:unknown):MotionPath|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<MotionPath>,d=defaultMotionPath();
 const points=Array.isArray(p.points)&&p.points.length===4?p.points.map((q,i)=>({x:clamp(finite(q?.x,d.points[i].x),-10000,10000),y:clamp(finite(q?.y,d.points[i].y),-10000,10000)})) as MotionPath['points']:d.points;
 const keys=new Map<number,MotionProgressKey>();if(Array.isArray(p.keys))for(const k of p.keys.slice(0,MAX_MOTION_KEYS))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<1e7)keys.set(k.frame,{frame:k.frame,progress:clamp(finite(k.progress,0),0,100)});
 return {...d,points,enabled:p.enabled!==false,autoOrient:p.autoOrient===true,constantSpeed:p.constantSpeed!==false,rotationOffset:clamp(finite(p.rotationOffset,0),-36000,36000),easing:['Linear','Ease in','Ease out','Ease in out'].includes(p.easing||'')?p.easing!:'Linear',keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)};
}
const ease=(t:number,m:string)=>m==='Ease in'?t*t:m==='Ease out'?1-(1-t)**2:m==='Ease in out'?t<.5?2*t*t:1-(-2*t+2)**2/2:t;
export function progressAt(p:MotionPath,frame:number,start:number,duration:number){
 const k=p.keys;
 if(!k.length)return ease(clamp((frame-start)/Math.max(1,duration-1),0,1),p.easing)*100;
 if(frame<=k[0].frame)return k[0].progress;const last=k[k.length-1];if(frame>=last.frame)return last.progress;
 let lo=0,hi=k.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(k[m].frame<=frame)lo=m;else hi=m}
 const a=k[lo],b=k[hi],t=ease((frame-a.frame)/(b.frame-a.frame),p.easing);return a.progress+(b.progress-a.progress)*t;
}
export function setMotionKey(p:MotionPath,frame:number,progress:number):MotionPath{
 if(!Number.isSafeInteger(frame))throw Error('Invalid motion keyframe.');
 if(p.keys.length>=MAX_MOTION_KEYS&&!p.keys.some(k=>k.frame===frame))throw Error('Maximum 120 motion keys.');
 return {...p,keys:[...p.keys.filter(k=>k.frame!==frame),{frame,progress:clamp(finite(progress,0),0,100)}].sort((a,b)=>a.frame-b.frame)};
}
function pointAt(points:MotionPath['points'],t:number):Point{
 const [a,b,c,d]=points,u=1-t;return{x:u**3*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t**3*d.x,y:u**3*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t**3*d.y};
}
const STEPS=160,cache=new WeakMap<MotionPath['points'],number[]>();
function arcTable(points:MotionPath['points']){
 const saved=cache.get(points);if(saved)return saved;const lengths=[0];let prev=points[0];
 for(let i=1;i<=STEPS;i++){const p=pointAt(points,i/STEPS);lengths.push(lengths[i-1]+Math.hypot(p.x-prev.x,p.y-prev.y));prev=p}
 cache.set(points,lengths);return lengths;
}
export function motionAt(p:MotionPath,progress:number){
 let t=clamp(progress/100,0,1);
 if(p.constantSpeed&&t>0&&t<1){const table=arcTable(p.points),target=t*table[STEPS];if(target>1e-9){let lo=0,hi=STEPS;while(hi-lo>1){const m=(lo+hi)>>1;if(table[m]<target)lo=m;else hi=m}t=(lo+(target-table[lo])/Math.max(1e-9,table[hi]-table[lo]))/STEPS}}
 const point=pointAt(p.points,t),[a,b,c,d]=p.points,u=1-t;
 let dx=3*u*u*(b.x-a.x)+6*u*t*(c.x-b.x)+3*t*t*(d.x-c.x),dy=3*u*u*(b.y-a.y)+6*u*t*(c.y-b.y)+3*t*t*(d.y-c.y);
 if(Math.hypot(dx,dy)<1e-8){const q=pointAt(p.points,Math.min(1,t+.001)),r=pointAt(p.points,Math.max(0,t-.001));dx=q.x-r.x;dy=q.y-r.y}
 return {...point,rotation:(Math.hypot(dx,dy)>1e-8?Math.atan2(dy,dx)*180/Math.PI:0)+p.rotationOffset};
}
export function applyMotionPath<T extends {x:number;y:number;rotation:number}>(base:T,p:MotionPath|undefined,frame:number,start:number,duration:number):T{
 if(!p?.enabled)return base;const m=motionAt(p,progressAt(p,frame,start,duration));
 // Path coordinates are offsets in the same local axes as the layer's position.
 return {...base,x:base.x+m.x,y:base.y+m.y,rotation:base.rotation+(p.autoOrient?m.rotation:0)};
}
