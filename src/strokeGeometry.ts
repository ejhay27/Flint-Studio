import type {Point,VectorContour} from './vectorNodes';
export type WidthPoint={at:number;scale:number};
export type WidthProfile={points:WidthPoint[];taperStart:number;taperEnd:number};
export const defaultWidthProfile=():WidthProfile=>({points:[{at:0,scale:1},{at:.5,scale:1},{at:1,scale:1}],taperStart:15,taperEnd:15});
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export function normalizeWidthProfile(v:unknown):WidthProfile|undefined{
 if(!v||typeof v!=='object')return undefined;
 const p=v as Partial<WidthProfile>,map=new Map<number,number>();
 if(Array.isArray(p.points))for(const x of p.points.slice(0,16))if(x&&Number.isFinite(x.at)&&Number.isFinite(x.scale))map.set(clamp(x.at,0,1),clamp(x.scale,0,3));
 if(!map.has(0))map.set(0,1);if(!map.has(1))map.set(1,1);
 return {points:[...map].sort((a,b)=>a[0]-b[0]).map(([at,scale])=>({at,scale})),taperStart:clamp(finite(p.taperStart,0),0,100),taperEnd:clamp(finite(p.taperEnd,0),0,100)};
}
export function widthScaleAt(p:WidthProfile,t:number,closed=false):number{
 t=clamp(t,0,1);const points=p.points;
 let a=points[0],b=points[points.length-1];
 for(let i=0;i<points.length-1;i++)if(t>=points[i].at&&t<=points[i+1].at){a=points[i];b=points[i+1];break}
 const seam=(points[0].scale+points[points.length-1].scale)/2;
 const v=(x:WidthPoint)=>closed&&(x.at===0||x.at===1)?seam:x.scale;
 const f=a===b?0:(t-a.at)/Math.max(1e-9,b.at-a.at);
 const taper=closed?1:Math.min(1,p.taperStart?t/(p.taperStart/100):1,p.taperEnd?(1-t)/(p.taperEnd/100):1);
 return Math.max(0,(v(a)+(v(b)-v(a))*f)*taper);
}
type Poly={points:Point[];dist:number[];length:number;closed:boolean};
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const add=(a:Point,b:Point)=>({x:a.x+b.x,y:a.y+b.y});
export function sampleStrokeContours(contours:VectorContour[]):Poly[]{
 return contours.flatMap(c=>{
  const points:Point[]=[],lengths:number[]=[];let length=0;
  const push=(p:Point)=>{if(points.length){const d=dist(points[points.length-1],p);if(d<1e-7)return;length+=d}points.push(p);lengths.push(length)};
  for(let i=0;i<c.nodes.length-(c.closed?0:1);i++){
   const a=c.nodes[i],b=c.nodes[(i+1)%c.nodes.length],p=a.point,q=add(p,a.out),r=add(b.point,b.in),s=b.point;
   if(!points.length)push(p);
   const steps=Math.max(4,Math.min(24,Math.ceil((dist(p,q)+dist(q,r)+dist(r,s))/8)));
   for(let j=1;j<=steps;j++){const t=j/steps,u=1-t;push({x:u*u*u*p.x+3*u*u*t*q.x+3*u*t*t*r.x+t*t*t*s.x,y:u*u*u*p.y+3*u*u*t*q.y+3*u*t*t*r.y+t*t*t*s.y})}
  }
  if(c.closed&&points.length>2&&dist(points[0],points[points.length-1])<1e-6){points.pop();lengths.pop()}
  return points.length>1&&length>1e-7?[{points,dist:lengths,length,closed:c.closed}]:[];
 });
}
const unit=(x:number,y:number)=>{const m=Math.hypot(x,y);return m>1e-9?{x:x/m,y:y/m}:{x:0,y:0}};
const fmt=(p:Point)=>[p.x,p.y].map(n=>Math.round(n*1000)/1000).join(' ');
const loop=(pts:Point[])=>pts.length?'M'+pts.map(fmt).join(' L')+' Z':'';
/** A bounded polygonal ribbon in vector-local units. Each contour is independent.
 * Closed contours have a continuous averaged seam, and no endpoint taper. */
export function strokeOutline(polys:Poly[],width:number,profile:WidthProfile,cap:CanvasLineCap='butt',miterLimit=4):string{
 if(width<=0)return '';
 return polys.map(poly=>{
  const {points,closed,length}=poly,n=points.length;
  const left:Point[]=[],right:Point[]=[];
  for(let i=0;i<n;i++){
   const p=points[i],prev=points[i===0?(closed?n-1:0):i-1],next=points[i===n-1?(closed?0:n-1):i+1];
   let a=unit(p.x-prev.x,p.y-prev.y),b=unit(next.x-p.x,next.y-p.y);
   if(!a.x&&!a.y)a=b;if(!b.x&&!b.y)b=a;
   const na={x:-a.y,y:a.x},nb={x:-b.y,y:b.x};
   let normal=unit(na.x+nb.x,na.y+nb.y);if(!normal.x&&!normal.y)normal=nb;
   const dot=Math.abs(normal.x*nb.x+normal.y*nb.y),half=width*widthScaleAt(profile,poly.dist[i]/length,closed)/2;
   const radius=half*Math.min(Math.max(1,miterLimit),1/Math.max(.1,dot));
   const extend=!closed&&cap==='square'?(i===0?-half:i===n-1?half:0):0;
   const center={x:p.x+b.x*extend,y:p.y+b.y*extend};
   left.push({x:center.x+normal.x*radius,y:center.y+normal.y*radius});right.push({x:center.x-normal.x*radius,y:center.y-normal.y*radius});
  }
  if(closed)return loop(left)+loop(right.slice().reverse());
  const arc=(i:number,from:Point,to:Point)=>{if(cap!=='round')return [];const center=points[i],r=dist(center,from);if(r<1e-6)return [];const angle=Math.atan2(from.y-center.y,from.x-center.x);return Array.from({length:7},(_,j)=>{const t=angle-Math.PI*(j+1)/8;return{x:center.x+Math.cos(t)*r,y:center.y+Math.sin(t)*r}})};
  return loop([...left,...arc(n-1,left[n-1],right[n-1]),...right.slice().reverse(),...arc(0,right[0],left[0])]);
 }).join(' ');
}
