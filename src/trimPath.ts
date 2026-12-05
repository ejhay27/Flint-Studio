import type {Point,VectorContour} from './vectorNodes';
import {ease} from './groupMotion';
export type TrimValues={start:number;end:number;offset:number};
export type TrimKey=TrimValues&{frame:number};
export type TrimPath=TrimValues&{enabled:boolean;hideFill:boolean;easing:string;keys:TrimKey[]};
export const MAX_TRIM_KEYS=120;
export const defaultTrimPath=():TrimPath=>({enabled:true,start:0,end:100,offset:0,hideFill:true,easing:'Linear',keys:[]});
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
export function normalizeTrimPath(value:unknown):TrimPath|undefined{
 if(!value||typeof value!=='object')return undefined;
 const p=value as Partial<TrimPath>,base=defaultTrimPath();
 const clean=(v:Partial<TrimValues>)=>({start:clamp(finite(v.start,0),0,100),end:clamp(finite(v.end,100),0,100),offset:clamp(finite(v.offset,0),-36000,36000)});
 const keys=new Map<number,TrimKey>();
 if(Array.isArray(p.keys))for(const k of p.keys.slice(0,MAX_TRIM_KEYS))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<=10000000)keys.set(k.frame,{frame:k.frame,...clean(k)});
 return {...base,...clean(p),enabled:p.enabled!==false,hideFill:p.hideFill!==false,easing:['Linear','Ease in','Ease out','Ease in out'].includes(p.easing||'')?p.easing!:'Linear',keys:[...keys.values()].sort((a,b)=>a.frame-b.frame)};
}
export function trimAt(p:TrimPath,frame:number):TrimValues{
 const keys=p.keys;if(!keys.length)return p;
 if(frame<=keys[0].frame)return keys[0];const last=keys[keys.length-1];if(frame>=last.frame)return last;
 let lo=0,hi=keys.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(keys[mid].frame<=frame)lo=mid;else hi=mid}
 const a=keys[lo],b=keys[hi],t=ease((frame-a.frame)/(b.frame-a.frame),p.easing);
 return {start:a.start+(b.start-a.start)*t,end:a.end+(b.end-a.end)*t,offset:a.offset+(b.offset-a.offset)*t};
}
export function setTrimKey(p:TrimPath,frame:number,values:TrimValues):TrimPath{
 if(!Number.isSafeInteger(frame))throw Error('Invalid trim keyframe.');
 if(p.keys.length>=MAX_TRIM_KEYS&&!p.keys.some(k=>k.frame===frame))throw Error('Maximum 120 trim keys per layer.');
 return {...p,keys:[...p.keys.filter(k=>k.frame!==frame),{frame,start:clamp(values.start,0,100),end:clamp(values.end,0,100),offset:clamp(values.offset,-36000,36000)}].sort((a,b)=>a.frame-b.frame)};
}
type Cubic=[Point,Point,Point,Point];
type Measured={curve:Cubic;length:number;table:number[];start:number;contour:number};
export type TrimGeometry={segments:Measured[];length:number};
const add=(a:Point,b:Point):Point=>({x:a.x+b.x,y:a.y+b.y});
const mix=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function split(c:Cubic,t:number):[Cubic,Cubic]{
 const [a,b,d,e]=c,p=mix(a,b,t),q=mix(b,d,t),r=mix(d,e,t),u=mix(p,q,t),v=mix(q,r,t),s=mix(u,v,t);
 return [[a,p,u,s],[s,v,r,e]];
}
const sample=(c:Cubic,t:number)=>split(c,t)[0][3];
const fmt=(p:Point)=>[p.x,p.y].map(n=>Math.round(n*10000)/10000).join(' ');
/** Bounded length lookup per cubic; curve output itself remains cubic, not polylines. */
export function measureTrimGeometry(contours:VectorContour[]):TrimGeometry{
 let length=0;const segments:Measured[]=[];
 contours.forEach((c,contour)=>{
  for(let i=0;i<c.nodes.length-(c.closed?0:1);i++){
   const a=c.nodes[i],b=c.nodes[(i+1)%c.nodes.length],curve:Cubic=[a.point,add(a.point,a.out),add(b.point,b.in),b.point];
   const table=[0];let prev=curve[0];
   for(let j=1;j<=48;j++){const p=sample(curve,j/48);table.push(table[j-1]+Math.hypot(p.x-prev.x,p.y-prev.y));prev=p}
   const len=table[48];if(len>1e-8){segments.push({curve,length:len,table,start:length,contour});length+=len}
  }
 });
 return {segments,length};
}
function timeAt(s:Measured,d:number){
 if(d<=0)return 0;if(d>=s.length)return 1;let lo=0,hi=48;while(hi-lo>1){const mid=(lo+hi)>>1;if(s.table[mid]<=d)lo=mid;else hi=mid}
 return (lo+(d-s.table[lo])/Math.max(1e-12,s.table[hi]-s.table[lo]))/48;
}
function slice(c:Cubic,a:number,b:number):Cubic{const left=split(c,b)[0];return a<=0?left:split(left,a/b)[1]}
export function trimGeometryPath(g:TrimGeometry,values:TrimValues):string{
 const span=Math.abs(values.end-values.start)/100;if(!g.length||span<1e-8)return '';
 const mod=(n:number)=>((n%1)+1)%1,start=mod(Math.min(values.start,values.end)/100+values.offset/360);
 const intervals:[number,number][]=span>=1-1e-8?[[0,1]]:start+span<=1?[[start,start+span]]:[[start,1],[0,start+span-1]];
 let d='';
 for(const [a,b] of intervals){
  let lastContour=-1,lastEnd=-Infinity;
  for(const s of g.segments){
   const from=Math.max(a*g.length,s.start),to=Math.min(b*g.length,s.start+s.length);if(to-from<=1e-8)continue;
   const c=slice(s.curve,timeAt(s,from-s.start),timeAt(s,to-s.start));
   if(lastContour!==s.contour||Math.abs(lastEnd-from)>1e-6)d+='M'+fmt(c[0])+' ';
   d+='C'+fmt(c[1])+' '+fmt(c[2])+' '+fmt(c[3])+' ';
   lastContour=s.contour;lastEnd=to;
  }
 }
 return d.trim();
}
