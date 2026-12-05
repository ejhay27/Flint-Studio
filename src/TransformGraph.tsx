import React from 'react';
import type {Layer} from './workspace';
import {boundedKeyFrame,graphValue} from './editingUX';
type Key=Layer['keys'][number];
type Props={layer:Layer;property:keyof Key;mode:string;fps:number;playhead:number;ease:(t:number,mode?:string,handleIn?:number,handleOut?:number)=>number;seek:(f:number)=>void;gesture:(e:React.PointerEvent,edit:(event:PointerEvent,base:import('./workspace').Project)=>import('./workspace').Project)=>void};
const W=320,H=152,L=40,R=306,T=12,B=126;
export function TransformGraph({layer,property,mode,fps,playhead,ease,seek,gesture}:Props){
 const keys=[...layer.keys].sort((a,b)=>a.frame-b.frame),first=layer.start,last=Math.max(first+1,layer.start+layer.duration-1);
 const speed=mode==='speed';
 const value=(k:Key)=>Number(k[property]??(property==='fov'?layer.fov:property==='zoom'?layer.zoom:0));
 const samples:{frame:number;value:number}[]=[];
 if(keys.length===1)samples.push({frame:first,value:speed?0:value(keys[0])},{frame:last,value:speed?0:value(keys[0])});
 for(let i=1;i<keys.length;i++){
  const a=keys[i-1],b=keys[i],span=b.frame-a.frame;if(span<=0)continue;
  for(let j=0;j<=24;j++){
   const t=j/24,curve=(u:number)=>ease(u,layer.easing,layer.handleIn,layer.handleOut),v=value(a)+(value(b)-value(a))*curve(t);
   const lo=Math.max(0,t-.002),hi=Math.min(1,t+.002),velocity=Math.abs((value(b)-value(a))*(curve(hi)-curve(lo))/Math.max(.0001,hi-lo)*fps/span);
   samples.push({frame:a.frame+t*span,value:speed?velocity:v});
  }
 }
 const values=samples.map(s=>s.value).filter(Number.isFinite),min0=speed?0:Math.min(0,...values),max0=Math.max(1,...values);
 const min=min0,max=max0===min0?min0+1:max0;
 const x=(f:number)=>L+(f-first)/(last-first)*(R-L),y=(v:number)=>B-(v-min)/(max-min)*(B-T);
 const path=samples.map((s,i)=>(i?'L':'M')+x(s.frame)+' '+y(s.value)).join(' ');
 const format=(v:number)=>Math.abs(v)>=100?String(Math.round(v)):Number(v.toFixed(2)).toString();
 const change=(e:React.PointerEvent<SVGCircleElement>,k:Key,index:number)=>{
  if(layer.locked||speed)return;
  const svg=e.currentTarget.ownerSVGElement!,r=svg.getBoundingClientRect();
  gesture(e,(ev,base)=>{
   const nx=Math.max(L,Math.min(R,(ev.clientX-r.left)/r.width*W)),ny=Math.max(T,Math.min(B,(ev.clientY-r.top)/r.height*H));
   const frame=boundedKeyFrame(keys.map(a=>a.frame),index,first+(nx-L)/(R-L)*(last-first),layer.start,layer.start+layer.duration-1);
   const v=graphValue(property,min+(B-ny)/(B-T)*(max-min));
   return {...base,layers:base.layers.map(l=>l.id===layer.id?{...l,keys:l.keys.map(q=>q.frame===k.frame?{...q,frame,[property]:v}:q).sort((a,b)=>a.frame-b.frame)}:l)};
  });
 };
 return <div className="transform-graph interactive-curve">
  <svg viewBox={'0 0 '+W+' '+H} preserveAspectRatio="none" role="img" aria-label={speed?'Transform speed graph':'Transform value graph'}>
   {[0,.25,.5,.75,1].map(i=><g key={i}><line x1={L} x2={R} y1={y(min+i*(max-min))} y2={y(min+i*(max-min))} className="graph-grid"/><text x={L-5} y={y(min+i*(max-min))+3} textAnchor="end">{format(min+i*(max-min))}</text></g>)}
   {[0,.25,.5,.75,1].map(i=><line key={i} x1={L+i*(R-L)} x2={L+i*(R-L)} y1={T} y2={B} className="graph-grid"/>)}
   {playhead>=first&&playhead<=last&&<line className="graph-playhead" x1={x(playhead)} x2={x(playhead)} y1={T} y2={B}/>}
   {samples.length>0&&<path d={path} className="graph-line"/>}
   {!keys.length&&<text x={(L+R)/2} y={H/2} textAnchor="middle">Add keyframes</text>}
   {!speed&&keys.map((k,i)=><g key={i}><circle className="graph-point" cx={x(k.frame)} cy={y(value(k))} r={12} fill="transparent" onPointerDown={e=>change(e,k,i)}/><circle className="graph-knob" cx={x(k.frame)} cy={y(value(k))} r={4.5} pointerEvents="none"/></g>)}
   <text x={L} y={H-7}>{format(first/fps)}s</text><text x={R} y={H-7} textAnchor="end">{format(last/fps)}s</text>
  </svg>
  <div className="graph-caption">{speed?'Speed (units per second) · read only':'Drag a point to change time and value'}</div>
  {!!keys.length&&<div className="graph-key-nav">{keys.map(k=><button key={k.frame} aria-pressed={Math.round(playhead)===k.frame} onClick={()=>seek(k.frame)}>{k.frame}f</button>)}</div>}
 </div>;
}
