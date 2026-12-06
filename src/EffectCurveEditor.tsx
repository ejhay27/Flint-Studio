import React,{useState} from 'react';
import {animatedEffectParams,editEffectParam,type EffectInstance,type EffectDefinition} from './effects';
import {FX_CURVE_MODES,fxTrack,normalizeFxCurve,removeFxKey,setFxCurve,moveFxKey,type FxCurveMode} from './effectCurves';
type Props={effect:EffectInstance;definition:EffectDefinition;start:number;duration:number;frame:number;fps:number;locked:boolean;onEdit:(fn:(e:EffectInstance)=>EffectInstance)=>void;onSeek:(frame:number)=>void;onGesture:(event:React.PointerEvent,edit:(event:PointerEvent,base:EffectInstance)=>EffectInstance)=>void};
const W=320,H=152,L=42,R=306,T=12,B=124;
const labels:Record<FxCurveMode,string>={linear:'Linear',hold:'Hold', 'ease-in':'Ease in','ease-out':'Ease out','ease-in-out':'Ease in out',bezier:'Custom Bézier'};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function EffectCurveEditor(p:Props){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(p.definition.params[0]?.key||'');
 const param=p.definition.params.find(q=>q.key===selected)||p.definition.params[0];
 if(!param)return null;
 if(!open)return <div className="fx-curve-editor"><button className="fx-curve-toggle" aria-expanded={false} onClick={()=>setOpen(true)}>Edit parameter curves</button></div>;
 const first=p.start,last=Math.max(first,p.start+p.duration-1),span=Math.max(1,last-first);
 const track=fxTrack(p.effect,param.key).filter(k=>k.frame>=first&&k.frame<=last);
 const exact=track.find(k=>Math.abs(k.frame-p.frame)<1e-7),frame=exact?.frame??Math.round(p.frame);
 const frameLabel=(f:number)=>Number(f.toFixed(3))+'f';
 const current=track.find(k=>k.frame===frame),prev=track.slice().reverse().find(k=>k.frame<frame),next=track.find(k=>k.frame>frame);
 const active=!!current&&!!next,curve=normalizeFxCurve(current?.curves?.[param.key]);
 const numeric=typeof param.initial==='number',sample=(f:number)=>animatedEffectParams(p.effect,f)[param.key]??param.initial;
 const min=param.min??0,max=Math.max(min+.00001,param.max??1);
 const x=(f:number)=>L+(f-first)/span*(R-L),y=(v:number)=>B-clamp((v-min)/(max-min),0,1)*(B-T);
 const samples=numeric?Array.from({length:65},(_,i)=>{const f=first+span*i/64;return [x(f),y(Number(sample(f)))]}):[];
 // Include exact key boundaries so Hold segments have a visible step.
 if(numeric)for(const k of track){if(k.frame>first)samples.push([x(k.frame-.0001),y(Number(sample(k.frame-.0001)))]);samples.push([x(k.frame),y(Number(sample(k.frame)))])}
 samples.sort((a,b)=>a[0]-b[0]);
 const path=samples.map((v,i)=>(i?'L':'M')+v.join(' ')).join(' ');
 const editable=!p.locked&&frame>=first&&frame<=last;
 return <div className="fx-curve-editor">
 <button className="fx-curve-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide':'Edit'} parameter curves</button>
 {open&&<div className="fx-curve-body">
 <label>Parameter <select aria-label="Effect curve parameter" value={param.key} onChange={e=>setSelected(e.target.value)}>{p.definition.params.map(q=><option key={q.key} value={q.key}>{q.label}</option>)}</select></label>
 <div className="fx-curve-nav"><button aria-label="Previous effect keyframe" disabled={!prev} onClick={()=>prev&&p.onSeek(prev.frame)}>‹</button><button disabled={!editable} onClick={()=>p.onEdit(e=>editEffectParam(e,param.key,animatedEffectParams(e,frame)[param.key]??param.initial,frame,true))}>{current?'Update key':'Add key'}</button><button aria-label="Next effect keyframe" disabled={!next} onClick={()=>next&&p.onSeek(next.frame)}>›</button><button disabled={!editable||!current} onClick={()=>p.onEdit(e=>removeFxKey(e,param.key,frame))}>Remove key</button></div>
 {numeric?<svg className="fx-curve-graph" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={param.label+' value graph'}>
 {[0,.25,.5,.75,1].map(v=><g key={v}><line className="fx-curve-grid" x1={L} x2={R} y1={T+v*(B-T)} y2={T+v*(B-T)}/><text x={L-5} y={T+v*(B-T)+3} textAnchor="end">{Number((max-v*(max-min)).toPrecision(3))}</text></g>)}
 {frame>=first&&frame<=last&&<line className="fx-curve-playhead" x1={x(frame)} x2={x(frame)} y1={T} y2={B}/>}
 <path className="fx-curve-path" d={path}/>
 {track.map((k,index)=><g key={index}><circle cx={x(k.frame)} cy={y(Number(k.params[param.key]))} r={12} fill="transparent" className="fx-curve-point" onPointerDown={event=>{if(p.locked||event.button!==0)return;const r=event.currentTarget.ownerSVGElement!.getBoundingClientRect();if(!r.width||!r.height)return;p.onGesture(event,(ev,base)=>{const sx=clamp((ev.clientX-r.left)/r.width*W,L,R),sy=clamp((ev.clientY-r.top)/r.height*H,T,B);const at=first+(sx-L)/(R-L)*span;let value=min+(B-sy)/(B-T)*(max-min);if(param.step&&param.step>=1)value=Math.round(value/param.step)*param.step;return moveFxKey(base,param.key,k.frame,at,clamp(value,min,max),first,last)})}}/><circle cx={x(k.frame)} cy={y(Number(k.params[param.key]))} r={4.5} className="fx-curve-knob" pointerEvents="none"/></g>)}
 <text x={L} y={H-8}>{(first/p.fps).toFixed(2)}s</text><text x={R} y={H-8} textAnchor="end">{(last/p.fps).toFixed(2)}s</text>
 </svg>:<div className="fx-color-track">{track.map(k=><button key={k.frame} aria-label={'Color key '+k.frame} onClick={()=>p.onSeek(k.frame)}><span style={{background:String(k.params[param.key])}}/>{frameLabel(k.frame)}</button>)}</div>}
 <div className="fx-curve-keys">{track.map(k=><button key={k.frame} aria-pressed={k.frame===frame} onClick={()=>p.onSeek(k.frame)}>{frameLabel(k.frame)}</button>)}</div>
 <label>Outgoing easing <select aria-label="Effect outgoing easing" value={curve.mode} disabled={!active||p.locked} onChange={e=>p.onEdit(f=>setFxCurve(f,param.key,frame,{mode:e.target.value as FxCurveMode}))}>{FX_CURVE_MODES.map(m=><option key={m} value={m}>{labels[m]}</option>)}</select></label>
 {curve.mode==='bezier'&&active&&<div className="fx-bezier-fields">{['X1','Y1','X2','Y2'].map((label,i)=><label key={label}>{label}<input type="number" min={0} max={1} step={.01} disabled={p.locked} value={curve.handles![i]} onChange={e=>{const value=Number(e.target.value);if(!Number.isFinite(value))return;const handles=[...curve.handles!] as [number,number,number,number];handles[i]=clamp(value,0,1);p.onEdit(f=>setFxCurve(f,param.key,frame,{mode:'bezier',handles}))}}/></label>)}</div>}
 <small>{active?'Easing controls the segment from this key to the next.':current?'Last key has no outgoing segment.':'Select or add a key to change its outgoing easing.'}</small>
 </div>}
 </div>;
}
