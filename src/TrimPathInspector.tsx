import React,{useEffect,useRef,useState} from 'react';
import {trimAt,setTrimKey,MAX_TRIM_KEYS,type TrimPath,type TrimValues} from './trimPath';
type Props={value:TrimPath;frame:number;locked:boolean;inRange:boolean;onChange:(v:TrimPath)=>void;onSeek:(frame:number)=>void;onError:(s:string)=>void};
export function TrimPathInspector(p:Props){
 const {value,frame}=p,values=trimAt(value,frame);
 const [draft,setDraft]=useState<TrimValues|null>(null);const latest=useRef<TrimValues|null>(null);
 useEffect(()=>{latest.current=null;setDraft(null)},[value,frame]);
 const current=draft||values;
 const apply=(v:TrimValues,force=false)=>{if(p.locked)return;try{if((force||value.keys.length)&&!p.inRange)throw Error('Move the playhead inside this layer.');p.onChange(force||value.keys.length?setTrimKey(value,frame,v):{...value,...v})}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 const finish=()=>{if(!latest.current)return;const v=latest.current;latest.current=null;setDraft(null);apply(v)};
 const cancel=()=>{latest.current=null;setDraft(null)};
 return <div className="inspect-section trim-path-inspector">
  <label className="inline-setting">Trim path<input type="checkbox" checked={value.enabled} disabled={p.locked} onChange={e=>p.onChange({...value,enabled:e.target.checked})}/></label>
  <label className="inline-setting">Stroke-only reveal<input type="checkbox" checked={value.hideFill} disabled={p.locked} onChange={e=>p.onChange({...value,hideFill:e.target.checked})}/></label>
  {(['start','end','offset'] as const).map(key=><div key={key}><label className="inline-setting">{key==='offset'?'Offset (°)':key==='start'?'Start (%)':'End (%)'}<input aria-label={'Trim '+key} type="number" min={key==='offset'?-36000:0} max={key==='offset'?36000:100} step="1" value={Math.round(current[key]*100)/100} disabled={p.locked} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))apply({...values,[key]:Math.max(key==='offset'?-36000:0,Math.min(key==='offset'?36000:100,n))})}}/></label><input aria-label={'Slide trim '+key} type="range" min={key==='offset'?-360:0} max={key==='offset'?360:100} step="1" disabled={p.locked} value={Math.max(key==='offset'?-360:0,Math.min(key==='offset'?360:100,current[key]))} onChange={e=>{const next={...current,[key]:+e.target.value};latest.current=next;setDraft(next)}} onPointerUp={finish} onPointerCancel={cancel} onBlur={finish} onKeyUp={finish} style={{width:'100%'}}/></div>)}
  <label className="inline-setting">Trim easing<select disabled={p.locked} value={value.easing} onChange={e=>p.onChange({...value,easing:e.target.value})}>{['Linear','Ease in','Ease out','Ease in out'].map(m=><option key={m}>{m}</option>)}</select></label>
  <button className="wide-btn" disabled={p.locked||!p.inRange||value.keys.length>=MAX_TRIM_KEYS&&!value.keys.some(k=>k.frame===frame)} onClick={()=>apply(values,true)}>Add trim keyframe</button>
  {value.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Trim · frame {k.frame}</button><button aria-label={'Delete trim key '+k.frame} disabled={p.locked} onClick={()=>{const keys=value.keys.filter(v=>v.frame!==k.frame);p.onChange({...value,...(!keys.length?values:{}),keys})}}>Delete</button></div>)}
  {!!value.keys.length&&<button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange({...value,...values,keys:[]})}>Freeze trim at playhead</button>}
 </div>;
}
