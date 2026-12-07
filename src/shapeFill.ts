import {ease} from './groupMotion';
export type FillStop={at:number;color:string};
export type GradientPoint={x:number;y:number;color:string};
export type FillPose={stops:FillStop[];angle:number;centerX:number;centerY:number;radius:number;points:GradientPoint[]};
export type FillKey=FillPose&{frame:number};
export type ShapeFill=FillPose&{mode:'solid'|'linear'|'radial'|'pattern'|'conic'|'mesh';stops:FillStop[];angle:number;centerX:number;centerY:number;radius:number;pattern:'checker'|'dots'|'stripes';size:number;foreground:string;background:string;easing:string;keys:FillKey[]};
export const MAX_FILL_STOPS=8;
export const MAX_FILL_KEYS=120;
export const MAX_GRADIENT_POINTS=8;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const number=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const color=(v:unknown,d:string)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
export function defaultShapeFill(base='#ffffff'):ShapeFill{return {mode:'solid',easing:'Linear',keys:[],points:[{x:0,y:0,color:color(base,'#ffffff')},{x:1,y:0,color:'#739cff'},{x:0,y:1,color:'#c47cce'},{x:1,y:1,color:'#f3b682'}],stops:[{at:0,color:color(base,'#ffffff')},{at:1,color:'#739cff'}],angle:0,centerX:0,centerY:0,radius:100,pattern:'checker',size:24,foreground:color(base,'#ffffff'),background:'#232832'}}
function cleanPose(p:Partial<FillPose>,d:FillPose):FillPose{
 const stops=Array.isArray(p.stops)?p.stops.slice(0,MAX_FILL_STOPS).filter(s=>s&&Number.isFinite(s.at)).map(s=>({at:clamp(s.at,0,1),color:color(s.color,d.stops[0].color)})).sort((a,b)=>a.at-b.at):d.stops;
 const points=Array.isArray(p.points)?p.points.slice(0,MAX_GRADIENT_POINTS).filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.y)).map(q=>({x:clamp(q.x,0,1),y:clamp(q.y,0,1),color:color(q.color,'#ffffff')})):d.points;
 return {stops:stops.length>=2?stops:d.stops,points:points.length>=2?points:d.points,angle:clamp(number(p.angle,d.angle),-36000,36000),centerX:clamp(number(p.centerX,d.centerX),-100,100),centerY:clamp(number(p.centerY,d.centerY),-100,100),radius:clamp(number(p.radius,d.radius),1,300)};
}
export function normalizeShapeFill(v:unknown,base='#ffffff'):ShapeFill|undefined{
 if(!v||typeof v!=='object')return undefined;
 const p=v as Partial<ShapeFill>,d=defaultShapeFill(base);
 const pose=cleanPose(p,d),keys=new Map<number,FillKey>();
 if(Array.isArray(p.keys))for(const k of p.keys.slice(0,MAX_FILL_KEYS))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<=10000000){const v=cleanPose(k,pose);if(v.stops.length===pose.stops.length&&v.points.length===pose.points.length)keys.set(k.frame,{frame:k.frame,...v})}
 return {...d,...pose,mode:p.mode==='linear'||p.mode==='radial'||p.mode==='pattern'||p.mode==='conic'||p.mode==='mesh'?p.mode:'solid',pattern:p.pattern==='dots'||p.pattern==='stripes'?p.pattern:'checker',size:clamp(Math.round(number(p.size,24)),4,128),foreground:color(p.foreground,d.foreground),background:color(p.background,d.background),easing:['Linear','Ease in','Ease out','Ease in out'].includes(p.easing||'')?p.easing!:'Linear',keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)};
}
export const cornerRoundness=(v:unknown)=>clamp(number(v,24),0,100);
export function gradientGeometry(s:ShapeFill,w:number,h:number){
 const angle=s.angle*Math.PI/180,x=Math.cos(angle),y=Math.sin(angle),extent=(Math.abs(x)*w+Math.abs(y)*h)/2;
 return {x1:-x*extent,y1:-y*extent,x2:x*extent,y2:y*extent,cx:s.centerX*w/200,cy:s.centerY*h/200,r:Math.max(.01,Math.max(w,h)*s.radius/200)};
}

const rgb=(c:string)=>[parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)];
const hex=(v:number[])=>'#'+v.map(n=>Math.round(clamp(n,0,255)).toString(16).padStart(2,'0')).join('');
export function mixFillColor(a:string,b:string,t:number){const x=rgb(a),y=rgb(b);return hex(x.map((n,i)=>n+(y[i]-n)*t))}
export function fillAt(s:ShapeFill|undefined,frame:number):ShapeFill|undefined{
 if(!s||!s.keys?.length)return s;const keys=s.keys;
 if(frame<=keys[0].frame)return {...s,...keys[0]};const last=keys[keys.length-1];if(frame>=last.frame)return {...s,...last};
 let lo=0,hi=keys.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(keys[m].frame<=frame)lo=m;else hi=m}
 const a=keys[lo],b=keys[hi],t=ease((frame-a.frame)/(b.frame-a.frame),s.easing),mix=(a:number,b:number)=>a+(b-a)*t;
 return {...s,angle:mix(a.angle,b.angle),centerX:mix(a.centerX,b.centerX),centerY:mix(a.centerY,b.centerY),radius:mix(a.radius,b.radius),stops:a.stops.map((p,i)=>({at:mix(p.at,b.stops[i].at),color:mixFillColor(p.color,b.stops[i].color,t)})),points:a.points.map((p,i)=>({x:mix(p.x,b.points[i].x),y:mix(p.y,b.points[i].y),color:mixFillColor(p.color,b.points[i].color,t)}))};
}
export function setFillKey(s:ShapeFill,frame:number,patch:Partial<FillPose>):ShapeFill{
 if(!Number.isSafeInteger(frame))throw Error('Invalid gradient keyframe.');
 if(s.keys.length>=MAX_FILL_KEYS&&!s.keys.some(k=>k.frame===frame))throw Error('Maximum 120 gradient keys.');
 const pose=cleanPose({...fillAt(s,frame),...patch},s);
 if(pose.stops.length!==s.stops.length||pose.points.length!==s.points.length)throw Error('Freeze the gradient animation before changing its control point count.');
 return {...s,keys:[...s.keys.filter(k=>k.frame!==frame),{frame,...pose}].sort((a,b)=>a.frame-b.frame)};
}
export function gradientColorAt(stops:FillStop[],t:number):string{
 if(t<=stops[0].at)return stops[0].color;for(let i=1;i<stops.length;i++)if(t<=stops[i].at){const a=stops[i-1],b=stops[i];return mixFillColor(a.color,b.color,(t-a.at)/Math.max(1e-9,b.at-a.at))}return stops[stops.length-1].color;
}
/** Bounded freeform point field, not a bicubic patch mesh. */
export function rasterGradient(s:ShapeFill,size=96):Uint8ClampedArray{
 const n=Math.max(2,Math.min(128,Math.round(size))),data=new Uint8ClampedArray(n*n*4),points=s.points.map(p=>({...p,rgb:rgb(p.color)}));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/(n-1),v=y/(n-1),i=(y*n+x)*4;
  if(s.mode==='mesh'){let weight=0,red=0,green=0,blue=0;for(const p of points){const d=(u-p.x)**2+(v-p.y)**2,w=1/Math.max(1e-8,d*d);weight+=w;red+=p.rgb[0]*w;green+=p.rgb[1]*w;blue+=p.rgb[2]*w}data[i]=red/weight;data[i+1]=green/weight;data[i+2]=blue/weight}
  else {const angle=Math.atan2(v-.5-s.centerY/200,u-.5-s.centerX/200)/(2*Math.PI)-s.angle/360,t=((angle%1)+1)%1;const c=rgb(gradientColorAt(s.stops,t));data.set(c,i)}
  data[i+3]=255;
 }return data;
}
