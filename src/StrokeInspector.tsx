import React,{useState,useEffect} from 'react';
import {strokeAt,setStrokeKey,normalizeStrokeStyle,MAX_STROKE_KEYS,type StrokeStyle,type StrokeValues} from './strokeStyle';
type Props={value:StrokeStyle;frame:number;inRange:boolean;locked:boolean;onChange:(v:StrokeStyle)=>void;onSeek:(n:number)=>void;onError:(s:string)=>void};
export function StrokeInspector(p:Props){
 const s=p.value,v=strokeAt(s,p.frame),[dash,setDash]=useState(s.dash.join(', '));
 useEffect(()=>setDash(s.dash.join(', ')),[s.dash]);
 const patch=(a:Partial<StrokeStyle>)=>{if(!p.locked)p.onChange(normalizeStrokeStyle({...s,...a})!)};
 const edit=(a:StrokeValues,force=false)=>{try{if(p.locked)return;if((force||s.keys.length)&&!p.inRange)throw Error('Move the playhead inside this layer.');p.onChange(force||s.keys.length?setStrokeKey(s,p.frame,a):normalizeStrokeStyle({...s,...a})!)}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 return <div className="inspect-section">
  <label className="inline-setting">Stroke width<input aria-label="Advanced stroke width" type="number" min="0" max="256" step=".5" disabled={p.locked} value={Math.round(v.width*100)/100} onChange={e=>edit({...v,width:Math.max(0,Math.min(256,+e.target.value))})}/></label>
  <label className="inline-setting">Line cap<select disabled={p.locked} value={s.cap} onChange={e=>patch({cap:e.target.value as CanvasLineCap})}>{['butt','round','square'].map(x=><option key={x}>{x}</option>)}</select></label>
  <label className="inline-setting">Line join<select disabled={p.locked} value={s.join} onChange={e=>patch({join:e.target.value as CanvasLineJoin})}>{['miter','round','bevel'].map(x=><option key={x}>{x}</option>)}</select></label>
  {s.join==='miter'&&<label className="inline-setting">Miter limit<input type="number" min="1" max="20" disabled={p.locked} value={s.miterLimit} onChange={e=>patch({miterLimit:+e.target.value})}/></label>}
  <div className="action-grid">{[['Solid',[]],['Dashed',[18,10]],['Dotted',[1,12]]] .map(([name,pattern])=><button key={String(name)} disabled={p.locked} onClick={()=>patch({dash:pattern as number[],...(name==='Dotted'?{cap:'round'}:{})})}>{String(name)}</button>)}</div>
  <label className="inline-setting">Dash pattern<input aria-label="Dash pattern" disabled={p.locked} value={dash} placeholder="18, 10" onChange={e=>setDash(e.target.value)} onBlur={()=>{const a=dash.trim()?dash.split(/[ ,]+/).map(Number):[];if(a.length>16||a.some(n=>!Number.isFinite(n)||n<=0)){p.onError('Use up to 16 positive dash lengths.');setDash(s.dash.join(', '));return}patch({dash:a})}}/></label>
  <label className="inline-setting">Dash offset<input type="number" disabled={p.locked} value={Math.round(v.dashOffset*100)/100} onChange={e=>edit({...v,dashOffset:Math.max(-100000,Math.min(100000,+e.target.value))})}/></label>
  <label className="inline-setting">Stroke paint<select disabled={p.locked} value={s.paint} onChange={e=>patch({paint:e.target.value as StrokeStyle['paint']})}><option value="solid">Solid</option><option value="linear">Linear gradient</option></select></label>
  {s.paint==='linear'&&<><label className="inline-setting">Start color<input type="color" disabled={p.locked} value={s.colorA} onChange={e=>patch({colorA:e.target.value})}/></label><label className="inline-setting">End color<input type="color" disabled={p.locked} value={s.colorB} onChange={e=>patch({colorB:e.target.value})}/></label><label className="inline-setting">Gradient angle<input type="number" disabled={p.locked} value={s.angle} onChange={e=>patch({angle:+e.target.value})}/></label></>}
  <label className="inline-setting">Stroke easing<select disabled={p.locked} value={s.easing} onChange={e=>patch({easing:e.target.value})}>{['Linear','Ease in','Ease out','Ease in out'].map(x=><option key={x}>{x}</option>)}</select></label>
  <button className="wide-btn" disabled={p.locked||!p.inRange||s.keys.length>=MAX_STROKE_KEYS&&!s.keys.some(k=>k.frame===p.frame)} onClick={()=>edit(v,true)}>Add stroke keyframe</button>
  {s.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Stroke · frame {k.frame}</button><button aria-label={'Delete stroke key '+k.frame} disabled={p.locked} onClick={()=>{const keys=s.keys.filter(x=>x.frame!==k.frame);patch({...(!keys.length?v:{}),keys})}}>Delete</button></div>)}
  {!!s.keys.length&&<button className="wide-btn" disabled={p.locked} onClick={()=>patch({...v,keys:[]})}>Freeze stroke at playhead</button>}
 </div>;
}
