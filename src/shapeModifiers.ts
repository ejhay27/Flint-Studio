import {ease} from './groupMotion';
import {MAX_VECTOR_NODES,type Point,type VectorContour,type VectorNode} from './vectorNodes';
export const MODIFIER_TYPES=['repeat','twist','pucker','zigzag','offset'] as const;
export type ModifierType=typeof MODIFIER_TYPES[number];
export type ModifierValues={amount:number;count:number;x:number;y:number;rotation:number;scale:number};
export type ShapeModifier=ModifierValues&{id:string;type:ModifierType;enabled:boolean;easing:string;keys:(ModifierValues&{frame:number})[]};
export const MAX_MODIFIERS=8,MAX_MODIFIER_KEYS=120;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const num=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export function defaultModifier(type:ModifierType,id:string):ShapeModifier{return {type,id,enabled:true,amount:type==='twist'?45:type==='pucker'?30:12,count:type==='repeat'?3:4,x:45,y:0,rotation:0,scale:100,easing:'Linear',keys:[]}}
function clean(v:Partial<ModifierValues>,d:ModifierValues):ModifierValues{return {amount:clamp(num(v.amount,d.amount),-360,360),count:clamp(Math.round(num(v.count,d.count)),1,16),x:clamp(num(v.x,d.x),-360,360),y:clamp(num(v.y,d.y),-360,360),rotation:clamp(num(v.rotation,d.rotation),-360,360),scale:clamp(num(v.scale,d.scale),10,200)}}
export function normalizeModifiers(v:unknown):ShapeModifier[]{
 if(!Array.isArray(v))return [];const ids=new Set<string>();
 return v.slice(0,MAX_MODIFIERS).flatMap(m=>{
  if(!m||typeof m.id!=='string'||ids.has(m.id)||!MODIFIER_TYPES.includes(m.type))return [];ids.add(m.id);
  const d=defaultModifier(m.type,m.id),base=clean(m,d),keys=new Map<number,ModifierValues&{frame:number}>();
  if(Array.isArray(m.keys))for(const k of m.keys.slice(0,MAX_MODIFIER_KEYS))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<1e7)keys.set(k.frame,{frame:k.frame,...clean(k,base)});
  return [{...d,...base,enabled:m.enabled!==false,easing:['Linear','Ease in','Ease out','Ease in out'].includes(m.easing)?m.easing:'Linear',keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)}];
 });
}
export function modifierAt(m:ShapeModifier,frame:number):ModifierValues{
 const k=m.keys;if(!k.length)return m;if(frame<=k[0].frame)return k[0];const last=k[k.length-1];if(frame>=last.frame)return last;
 let i=1;while(k[i].frame<frame)i++;const a=k[i-1],b=k[i],t=ease((frame-a.frame)/(b.frame-a.frame),m.easing);
 const mix=(x:number,y:number)=>x+(y-x)*t;
 return {amount:mix(a.amount,b.amount),count:Math.round(mix(a.count,b.count)),x:mix(a.x,b.x),y:mix(a.y,b.y),rotation:mix(a.rotation,b.rotation),scale:mix(a.scale,b.scale)};
}
export function keyModifier(m:ShapeModifier,frame:number,v:ModifierValues):ShapeModifier{
 if(!Number.isSafeInteger(frame))throw Error('Invalid modifier frame.');if(m.keys.length>=MAX_MODIFIER_KEYS&&!m.keys.some(k=>k.frame===frame))throw Error('Maximum 120 modifier keys.');
 return {...m,keys:[...m.keys.filter(k=>k.frame!==frame),{frame,...clean(v,m)}].sort((a,b)=>a.frame-b.frame)};
}
const add=(a:Point,b:Point)=>({x:a.x+b.x,y:a.y+b.y});
const sub=(a:Point,b:Point)=>({x:a.x-b.x,y:a.y-b.y});
const mul=(a:Point,k:number)=>({x:a.x*k,y:a.y*k});
const norm=(a:Point)=>mul(a,1/(Math.hypot(a.x,a.y)||1));
const transform=(c:VectorContour,fn:(p:Point)=>Point):VectorContour=>({...c,nodes:c.nodes.map(n=>{const p=fn(n.point);return {...n,point:p,in:sub(fn(add(n.point,n.in)),p),out:sub(fn(add(n.point,n.out)),p)}})});
const center=(c:VectorContour)=>mul(c.nodes.reduce((p,n)=>add(p,n.point),{x:0,y:0}),1/Math.max(1,c.nodes.length));
const rot=(p:Point,a:number)=>({x:p.x*Math.cos(a)-p.y*Math.sin(a),y:p.x*Math.sin(a)+p.y*Math.cos(a)});
function cubic(a:VectorNode,b:VectorNode,t:number):Point{const u=1-t,p=a.point,q=add(p,a.out),s=b.point,r=add(s,b.in);return add(add(mul(p,u*u*u),mul(q,3*u*u*t)),add(mul(r,3*u*t*t),mul(s,t*t*t)))}
function normalAt(c:VectorContour,i:number):Point{
 const a=c.nodes[i].point,prev=c.nodes[i===0?(c.closed?c.nodes.length-1:0):i-1].point,next=c.nodes[i===c.nodes.length-1?(c.closed?0:i):i+1].point,d=norm(sub(next,prev));return {x:d.y,y:-d.x}
}
export function applyShapeModifiers(input:VectorContour[],mods:ShapeModifier[],frame:number):VectorContour[]{
 let contours=input;
 for(const m of mods.slice(0,MAX_MODIFIERS)){
  if(!m.enabled)continue;const v=modifierAt(m,frame),count=contours.reduce((n,c)=>n+c.nodes.length,0);
  if(m.type==='repeat'){
   const copies=Math.min(v.count,Math.floor(MAX_VECTOR_NODES/Math.max(1,count)));
   const source=contours;contours=Array.from({length:Math.max(1,copies)},(_,i)=>source.map(c=>transform(c,p=>add(mul(rot(p,v.rotation*i*Math.PI/180),Math.pow(v.scale/100,i)),{x:v.x*i,y:v.y*i})))).flat();
  }else if(m.type==='twist'){
   contours=contours.map(c=>{const o=center(c),r=Math.max(1,...c.nodes.map(n=>Math.hypot(n.point.x-o.x,n.point.y-o.y)));return transform(c,p=>{const d=sub(p,o);return add(o,rot(d,Math.hypot(d.x,d.y)/r*v.amount*Math.PI/180))})});
  }else if(m.type==='pucker'){
   contours=contours.map(c=>{const o=center(c),a=clamp(v.amount/100,-2, .95);return {...c,nodes:c.nodes.map(n=>({...n,point:add(o,mul(sub(n.point,o),1-a)),in:mul(n.in,1+a),out:mul(n.out,1+a)}))}});
  }else if(m.type==='offset'){
   contours=contours.map(c=>{const signed=c.nodes.reduce((sum,n,i)=>{const b=c.nodes[(i+1)%c.nodes.length].point;return sum+n.point.x*b.y-b.x*n.point.y},0),dir=c.closed&&signed<0?-1:1;return {...c,nodes:c.nodes.map((n,i)=>({...n,point:add(n.point,mul(normalAt(c,i),v.amount*dir))}))}});
  }else if(m.type==='zigzag'&&Math.abs(v.amount)>1e-6){
   const steps=Math.max(2,Math.min(v.count*2,Math.floor((MAX_VECTOR_NODES-contours.length)/Math.max(1,count))));
   if(count*steps+contours.length>MAX_VECTOR_NODES)continue;
   contours=contours.map(c=>{const nodes:VectorNode[]=[];for(let i=0;i<c.nodes.length-(c.closed?0:1);i++){const a=c.nodes[i],b=c.nodes[(i+1)%c.nodes.length];for(let j=0;j<steps;j++){const t=j/steps,p=cubic(a,b,t),d=norm(sub(cubic(a,b,Math.min(1,t+.002)),cubic(a,b,Math.max(0,t-.002))));nodes.push({point:add(p,mul({x:d.y,y:-d.x},j%2?v.amount:0)),in:{x:0,y:0},out:{x:0,y:0},smooth:false})}}if(!c.closed)nodes.push(c.nodes[c.nodes.length-1]);return {...c,nodes}});
  }
  if(contours.some(c=>c.nodes.some(n=>[n.point,n.in,n.out].some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>100000||Math.abs(p.y)>100000))))return input;
 }
 return contours;
}
