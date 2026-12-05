import React from 'react';
import {normalizeSpeedRamp,speedAt,speedPoints,visibleSpeedRamp,type SpeedRamp} from './retiming';

export function SpeedCurveEditor({ramp,rate,duration,localFrame,locked,onChange}:{ramp?:SpeedRamp;rate:number;duration:number;localFrame:number;locked:boolean;onChange:(r:SpeedRamp)=>void}){
 const r=visibleSpeedRamp(ramp??{from:rate,to:rate,span:Math.max(1,duration),offset:0},duration);
 const points=speedPoints(r),top=Math.max(2,...points.map(p=>p.rate)),frame=Math.max(0,Math.min(r.span,Math.round(localFrame)));
 const x=(f:number)=>12+256*f/r.span,y=(v:number)=>88-76*v/top;
 const add=()=>{if(frame<=0||frame>=r.span||points.length>=64||points.some(p=>p.frame===frame))return;onChange(normalizeSpeedRamp({...r,points:[...(r.points||[]),{frame,rate:speedAt(frame,r)}]})!)};
 const edit=(index:number,value:number)=>{if(!Number.isFinite(value))return;const next={...r,points:(r.points||[]).map(p=>({...p}))};if(index===0)next.from=value;else if(index===points.length-1)next.to=value;else next.points[index-1].rate=value;onChange(normalizeSpeedRamp(next)!)};
 return <div style={{display:'grid',gap:8,minWidth:0}}>
  <svg role="img" aria-label="Video speed curve" viewBox="0 0 280 108" style={{width:'100%',background:'rgba(128,128,128,.08)',borderRadius:6}}>
   {[0,.5,1].map(v=><line key={v} x1={12} x2={268} y1={y(v*top)} y2={y(v*top)} stroke="currentColor" opacity=".15"/>)}
   <line x1={x(frame)} x2={x(frame)} y1="8" y2="88" stroke="currentColor" opacity=".5" strokeDasharray="3 3"/>
   <polyline points={points.map(p=>x(p.frame)+','+y(p.rate)).join(' ')} fill="none" stroke="#d8a76b" strokeWidth="2"/>
   {points.map(p=><circle key={p.frame} cx={x(p.frame)} cy={y(p.rate)} r="3.5" fill="#d8a76b"/>)}
   <text x="12" y="102" fill="currentColor" fontSize="9">0f</text><text x="268" y="102" textAnchor="end" fill="currentColor" fontSize="9">{r.span}f</text>
  </svg>
  <button className="wide-btn" disabled={locked||frame<=0||frame>=r.span||points.length>=64||points.some(p=>p.frame===frame)} onClick={add}>Add speed point at playhead</button>
  {points.map((p,i)=><div key={p.frame} style={{display:'flex',gap:6,alignItems:'center'}}>
   <label style={{flex:1,minWidth:0}}>{Math.round(p.frame*100)/100}f <input aria-label={'Speed at frame '+p.frame} type="number" min="0" max="8" step=".1" disabled={locked} value={Math.round(p.rate*1000)/1000} onChange={e=>edit(i,Number(e.target.value))}/></label>
   {i>0&&i<points.length-1&&<button disabled={locked} aria-label={'Remove speed point at frame '+p.frame} onClick={()=>onChange({...r,points:r.points?.filter(q=>q.frame!==p.frame)})}>Remove</button>}
  </div>)}
 </div>
}
