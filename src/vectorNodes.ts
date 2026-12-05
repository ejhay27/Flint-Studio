export type Point={x:number;y:number};
export type VectorNode={point:Point;in:Point;out:Point;smooth:boolean};
export type VectorContour={nodes:VectorNode[];closed:boolean};
export const MAX_VECTOR_NODES=256;
const zero=()=>({x:0,y:0});
const add=(a:Point,b:Point)=>({x:a.x+b.x,y:a.y+b.y});
const sub=(a:Point,b:Point)=>({x:a.x-b.x,y:a.y-b.y});
const mix=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const node=(x:number,y:number):VectorNode=>({point:{x,y},in:zero(),out:zero(),smooth:false});
const fmt=(n:number)=>String(Math.round(n*10000)/10000);
const coords=(p:Point)=>fmt(p.x)+' '+fmt(p.y);
export function contourPath(c:VectorContour):string{
 if(!c.nodes.length)return 'M0 0';
 let d='M'+coords(c.nodes[0].point);
 const count=c.closed?c.nodes.length:c.nodes.length-1;
 for(let i=0;i<count;i++){const a=c.nodes[i],b=c.nodes[(i+1)%c.nodes.length];
  d+=' C'+coords(add(a.point,a.out))+' '+coords(add(b.point,b.in))+' '+coords(b.point);
 }
 return d+(c.closed?' Z':'');
}
export function moveVectorNode(c:VectorContour,index:number,part:'point'|'in'|'out',position:Point):VectorContour{
 const a=c.nodes[index];if(!a||!Number.isFinite(position.x)||!Number.isFinite(position.y))return c;
 let next={...a};if(part==='point')next.point=position;
 else{next[part]=sub(position,a.point);
  if(a.smooth){const other=part==='in'?'out':'in',len=Math.hypot(a[other].x,a[other].y),m=Math.hypot(next[part].x,next[part].y);if(m>1e-6)next[other]={x:-next[part].x*len/m,y:-next[part].y*len/m}}
 }
 return {...c,nodes:c.nodes.map((n,i)=>i===index?next:n)};
}
export function setNodeMode(c:VectorContour,index:number,smooth:boolean):VectorContour{
 const a=c.nodes[index];if(!a)return c;let next={...a,smooth};
 if(smooth){
  let out=a.out;const prev=c.nodes[(index+c.nodes.length-1)%c.nodes.length],after=c.nodes[(index+1)%c.nodes.length];
  if(Math.hypot(out.x,out.y)<1e-6){const v=sub(after.point,prev.point);out={x:v.x/6,y:v.y/6}}
  const m=Math.hypot(out.x,out.y),len=Math.hypot(a.in.x,a.in.y)||m;
  next={...next,out,in:m>1e-6?{x:-out.x*len/m,y:-out.y*len/m}:zero()};
 }else next={...next,in:zero(),out:zero()};
 return {...c,nodes:c.nodes.map((n,i)=>i===index?next:n)};
}
/** Exact de Casteljau subdivision. Inserting an anchor does not alter geometry. */
export function splitVectorSegment(c:VectorContour,index:number,t=.5):VectorContour{
 if(c.nodes.length>=MAX_VECTOR_NODES||index<0||index>=c.nodes.length-(c.closed?0:1))return c;
 t=Math.max(.001,Math.min(.999,t));
 const j=(index+1)%c.nodes.length,a=c.nodes[index],b=c.nodes[j],p0=a.point,p1=add(p0,a.out),p3=b.point,p2=add(p3,b.in);
 const q0=mix(p0,p1,t),q1=mix(p1,p2,t),q2=mix(p2,p3,t),r0=mix(q0,q1,t),r1=mix(q1,q2,t),s=mix(r0,r1,t);
 const nodes=c.nodes.map((n,i)=>i===index?{...n,out:sub(q0,p0)}:i===j?{...n,in:sub(q2,p3)}:n);
 nodes.splice(index+1,0,{point:s,in:sub(r0,s),out:sub(r1,s),smooth:true});return {...c,nodes};
}
export function removeVectorNode(c:VectorContour,index:number):VectorContour{
 if(c.nodes.length<=(c.closed?3:2)||index<0||index>=c.nodes.length)return c;
 return {...c,nodes:c.nodes.filter((_,i)=>i!==index)};
}
export function setContourClosed(c:VectorContour,closed:boolean):VectorContour{
 return closed&&c.nodes.length<3?c:{...c,closed};
}
export function primitiveContour(kind:string,roundness=24):VectorContour|undefined{
 const w=360,h=360;
 if(kind==='rounded rectangle'){const r=180*Math.max(0,Math.min(100,Number.isFinite(roundness)?roundness:24))/100;if(r<1e-6)return primitiveContour('rectangle');if(r>=179.999){const k=180*.5522847498307936;return {closed:true,nodes:[{point:{x:180,y:0},in:{x:0,y:-k},out:{x:0,y:k},smooth:true},{point:{x:0,y:180},in:{x:k,y:0},out:{x:-k,y:0},smooth:true},{point:{x:-180,y:0},in:{x:0,y:k},out:{x:0,y:-k},smooth:true},{point:{x:0,y:-180},in:{x:-k,y:0},out:{x:k,y:0},smooth:true}]}}const k=r*.5522847498307936,points=[[-180+r,-180],[180-r,-180],[180,-180+r],[180,180-r],[180-r,180],[-180+r,180],[-180,180-r],[-180,-180+r]],ins=[[0,-k],[0,0],[-0,-k],[0,0],[k,0],[0,0],[0,k],[0,0]],outs=[[0,0],[k,0],[0,0],[0,k],[0,0],[-k,0],[0,0],[0,-k]];ins[0]=[-k,0];return {closed:true,nodes:points.map(([x,y],i)=>({point:{x,y},in:{x:ins[i][0],y:ins[i][1]},out:{x:outs[i][0],y:outs[i][1]},smooth:true}))}}
 if(kind==='rectangle')return {closed:true,nodes:[node(-180,-180),node(180,-180),node(180,180),node(-180,180)]};
 if(kind==='triangle')return {closed:true,nodes:[node(0,-180),node(180,180),node(-180,180)]};
 if(kind==='diamond')return {closed:true,nodes:[node(0,-180),node(180,0),node(0,180),node(-180,0)]};
 if(kind==='star'||kind==='polygon')return {closed:true,nodes:Array.from({length:kind==='star'?10:6},(_,i)=>{const count=kind==='star'?10:6,a=-Math.PI/2+i*2*Math.PI/count,r=kind==='star'&&i%2?.42:.5;return node(Math.cos(a)*w*r,Math.sin(a)*h*r)})};
 if(kind==='circle'||kind==='ellipse'){
  const r=360*.46,k=r*.5522847498307936;
  return {closed:true,nodes:[{point:{x:r,y:0},in:{x:0,y:-k},out:{x:0,y:k},smooth:true},{point:{x:0,y:r},in:{x:k,y:0},out:{x:-k,y:0},smooth:true},{point:{x:-r,y:0},in:{x:0,y:k},out:{x:0,y:-k},smooth:true},{point:{x:0,y:-r},in:{x:-k,y:0},out:{x:k,y:0},smooth:true}]};
 }
 return undefined;
}
