import type {Point,VectorContour} from './vectorNodes';
import type {WidthProfile} from './strokeGeometry';
export type PenSample=Point&{pressure:number};
export const MAX_PEN_SAMPLES=2048;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const zero=()=>({x:0,y:0});
export function stabilizeSample(previous:PenSample,next:PenSample,amount:number):PenSample{
 const t=1-clamp(amount,0,.9);
 return {x:previous.x+(next.x-previous.x)*t,y:previous.y+(next.y-previous.y)*t,pressure:previous.pressure+(next.pressure-previous.pressure)*t};
}
function segmentDistance(p:Point,a:Point,b:Point){
 const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/d,0,1):0;
 return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
/** Iterative RDP simplification; cap anchors and preserve both endpoints. */
export function simplifyPen(samples:PenSample[],tolerance:number):PenSample[]{
 if(samples.length<=2)return samples.slice();
 const keep=new Set([0,samples.length-1]),stack:[[number,number]]|[number,number][]=[[0,samples.length-1]];
 while(stack.length&&keep.size<256){const [a,b]=stack.pop()!;let best=tolerance,index=-1;
  for(let i=a+1;i<b;i++){const d=segmentDistance(samples[i],samples[a],samples[b]);if(d>best){best=d;index=i}}
  if(index>=0){keep.add(index);stack.push([a,index],[index,b])}
 }
 return [...keep].sort((a,b)=>a-b).map(i=>samples[i]);
}
export function fitPenStroke(samples:PenSample[],tolerance=2,smooth=true):VectorContour|undefined{
 const cleaned=samples.slice(0,MAX_PEN_SAMPLES).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.pressure));
 if(cleaned.length<2)return undefined;
 const points=simplifyPen(cleaned,clamp(tolerance,.25,20)).filter((p,i,a)=>i===0||distance(p,a[i-1])>.01);
 if(points.length<2)return undefined;
 return {closed:false,nodes:points.map((p,i)=>{
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
  const incoming=smooth&&i>0?distance(a,p)/3:0,outgoing=smooth&&i<points.length-1?distance(p,b)/3:0;
  return {point:{x:p.x,y:p.y},in:{x:-dx/len*incoming,y:-dy/len*incoming},out:{x:dx/len*outgoing,y:dy/len*outgoing},smooth:smooth&&i>0&&i<points.length-1}
 })};
}
export function pressureProfile(samples:PenSample[]):WidthProfile|undefined{
 if(samples.length<2)return undefined;const cumulative=[0];
 for(let i=1;i<samples.length;i++)cumulative.push(cumulative[i-1]+distance(samples[i-1],samples[i]));
 const total=cumulative[cumulative.length-1];if(total<.01)return undefined;
 let i=1;
 return {taperStart:0,taperEnd:0,points:Array.from({length:16},(_,j)=>{
  const at=j/15,target=at*total;while(i<cumulative.length-1&&cumulative[i]<target)i++;
  const f=(target-cumulative[i-1])/Math.max(1e-8,cumulative[i]-cumulative[i-1]);
  const p=samples[i-1].pressure+(samples[i].pressure-samples[i-1].pressure)*f;
  return {at,scale:.15+1.85*clamp(p,0,1)}
 })};
}
export function appendPrecisionAnchor(c:VectorContour,point:Point,handle:Point):VectorContour{
 if(c.nodes.length>=256)return c;
 return {...c,nodes:[...c.nodes,{point,in:{x:-handle.x,y:-handle.y},out:handle,smooth:Math.hypot(handle.x,handle.y)>0}]};
}
