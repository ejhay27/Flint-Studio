import React,{useRef,useState} from 'react';
import {defaultMotionPath,normalizeMotionPath,progressAt,motionAt,setMotionKey,MAX_MOTION_KEYS,type MotionPath} from './motionPath';
type Props={value?:MotionPath;frame:number;start:number;duration:number;locked:boolean;onChange:(v:MotionPath|undefined)=>void;onSeek:(f:number)=>void;onError:(s:string)=>void};
export function MotionPathInspector(p:Props){
 const v=p.value||defaultMotionPath(),progress=progressAt(v,p.frame,p.start,p.duration),inRange=p.frame>=p.start&&p.frame<p.start+p.duration;
 const [draft,setDraft]=useState<MotionPath['points']|null>(null),drag=useRef<{index:number;id:number;matrix:DOMMatrix;latest:MotionPath['points']}|null>(null);
 const svg=useRef<SVGSVGElement>(null),points=draft||v.points;
 const patch=(x:Partial<MotionPath>)=>{if(!p.locked)p.onChange(normalizeMotionPath({...v,...x}))};
 const minX=Math.min(-100,...v.points.map(q=>q.x)),maxX=Math.max(100,...v.points.map(q=>q.x)),minY=Math.min(-100,...v.points.map(q=>q.y)),maxY=Math.max(100,...v.points.map(q=>q.y)),size=Math.max(maxX-minX,maxY-minY)*1.25;
 const dot=motionAt({...v,points},progress),d='M'+points[0].x+' '+points[0].y+' C'+points.slice(1).map(q=>q.x+' '+q.y).join(' ');
 const setKey=(n:number)=>{try{if(!inRange)throw Error('Move the playhead inside this layer.');p.onChange(setMotionKey(v,p.frame,n))}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 const finish=(e:React.PointerEvent<SVGSVGElement>,save:boolean)=>{const a=drag.current;if(!a||a.id!==e.pointerId)return;drag.current=null;setDraft(null);if(save)patch({points:a.latest})};
 if(!p.value)return <button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange(defaultMotionPath())}>Add motion path</button>;
 return <div className="vector-node-editor">
 <label className="inline-setting">Motion path<input type="checkbox" disabled={p.locked} checked={v.enabled} onChange={e=>patch({enabled:e.target.checked})}/></label>
 <svg ref={svg} viewBox={[(minX+maxX-size)/2,(minY+maxY-size)/2,size,size].join(' ')} aria-label="Motion path curve" onPointerMove={e=>{const a=drag.current;if(!a||a.id!==e.pointerId)return;const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(a.matrix);a.latest=a.latest.map((pt,i)=>i===a.index?{x:Math.max(-10000,Math.min(10000,q.x)),y:Math.max(-10000,Math.min(10000,q.y))}:pt) as MotionPath['points'];setDraft(a.latest)}} onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}>
 <path d={'M'+points[0].x+' '+points[0].y+'L'+points[1].x+' '+points[1].y+' M'+points[2].x+' '+points[2].y+'L'+points[3].x+' '+points[3].y} stroke="#818b9d" strokeWidth={size/320} fill="none"/>
 <path d={d} stroke="#a4bdff" strokeWidth={size/150} fill="none"/>
 {points.map((q,i)=><g key={i}><circle cx={q.x} cy={q.y} r={size/70} fill={i===0||i===3?'#a4bdff':'#222'} stroke="#a4bdff" strokeWidth={size/200}/><circle aria-label={['Start','Start handle','End handle','End'][i]} cx={q.x} cy={q.y} r={size/20} fill="transparent" onPointerDown={e=>{if(p.locked||drag.current||e.button!==0)return;const m=svg.current?.getScreenCTM()?.inverse();if(!m)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={index:i,id:e.pointerId,matrix:m,latest:v.points}}}/></g>)}
 <circle cx={dot.x} cy={dot.y} r={size/55} fill="#ffffff" pointerEvents="none"/>
 </svg>
 {v.points.map((q,i)=><div key={i} className="prop-grid">{(['x','y'] as const).map(k=><label key={k}>{['Start','Handle A','Handle B','End'][i]} {k.toUpperCase()}<input type="number" disabled={p.locked} value={Math.round(q[k]*100)/100} onChange={e=>patch({points:v.points.map((a,j)=>j===i?{...a,[k]:+e.target.value}:a) as MotionPath['points']})}/></label>)}</div>)}
 <label className="inline-setting">Constant path speed<input type="checkbox" checked={v.constantSpeed} disabled={p.locked} onChange={e=>patch({constantSpeed:e.target.checked})}/></label>
 <label className="inline-setting">Auto orientation<input type="checkbox" checked={v.autoOrient} disabled={p.locked} onChange={e=>patch({autoOrient:e.target.checked})}/></label>
 {v.autoOrient&&<label className="inline-setting">Rotation offset (°)<input type="number" disabled={p.locked} value={v.rotationOffset} onChange={e=>patch({rotationOffset:+e.target.value})}/></label>}
 <label className="inline-setting">Progress (%)<input type="number" min="0" max="100" disabled={p.locked||!inRange} value={Math.round(progress*100)/100} onChange={e=>setKey(+e.target.value)}/></label>
 <label className="inline-setting">Progress easing<select disabled={p.locked} value={v.easing} onChange={e=>patch({easing:e.target.value})}>{['Linear','Ease in','Ease out','Ease in out'].map(s=><option key={s}>{s}</option>)}</select></label>
 <button className="wide-btn" disabled={p.locked||!inRange||v.keys.length>=MAX_MOTION_KEYS&&!v.keys.some(k=>k.frame===p.frame)} onClick={()=>setKey(progress)}>Add motion keyframe</button>
 {v.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Motion · frame {k.frame}</button><button disabled={p.locked} onClick={()=>patch({keys:v.keys.filter(x=>x.frame!==k.frame)})}>Delete</button></div>)}
 <button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange(undefined)}>Remove motion path</button>
 <p className="inspect-hint">Drag the endpoints and handles. Without progress keys, travel spans the clip. Path positions are offsets from the existing layer transform; linear progress gives approximately constant speed.</p>
 </div>
}
