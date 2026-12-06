import React,{useState} from 'react';
import type {Mask} from './masking';
import {maskValuesAt,keyMaskValues,maskTrackFromFrames,cleanMaskValues,MASK_FIELDS,type MaskValues} from './maskProperties';
import type {TrackData} from './trace';
type Props={mask:Mask;frame:number;locked:boolean;inRange:boolean;track?:TrackData;width:number;height:number;onChange:(patch:Partial<Mask>)=>void;onSeek:(f:number)=>void;onError:(s:string)=>void;onMove:(d:number)=>void;index:number;count:number};
export function MaskPropertyInspector(p:Props){
 const m=p.mask,v=maskValuesAt(m,p.frame),keys=m.propertyKeys||[],[point,setPoint]=useState(0),[confidence,setConfidence]=useState(.35);
 const edit=(patch:Partial<MaskValues>,force=false)=>{try{if(force||keys.length){if(!p.inRange)throw Error('Move the playhead inside the layer.');p.onChange({propertyKeys:keyMaskValues(m,p.frame,patch)})}else p.onChange(cleanMaskValues({...v,...patch}))}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 const fields=m.brush?MASK_FIELDS.slice(0,4):MASK_FIELDS;
 return <div className="inspect-section">
 <div className="action-grid"><button disabled={p.locked||p.index===0} onClick={()=>p.onMove(-1)}>Move mask up</button><button disabled={p.locked||p.index===p.count-1} onClick={()=>p.onMove(1)}>Move mask down</button></div>
 <div className="prop-grid">{fields.map(k=><label key={k}>{k==='featherX'?'Feather X':k==='featherY'?'Feather Y':k==='expansion'?'Expansion':k==='opacity'?'Opacity':k==='rotation'?'Rotation':k==='scale'?'Scale':k.toUpperCase()}<input type="number" step={k==='opacity'||k==='scale'?'.01':'1'} value={Math.round(v[k]*100)/100} disabled={p.locked} onChange={e=>edit({[k]:+e.target.value})}/></label>)}</div>
 <label className="inline-setting">Property easing<select disabled={p.locked} value={m.propertyEasing||'Linear'} onChange={e=>p.onChange({propertyEasing:e.target.value})}>{['Linear','Hold','Ease in','Ease out','Ease in out'].map(x=><option key={x}>{x}</option>)}</select></label>
 <button className="wide-btn" disabled={p.locked||!p.inRange} onClick={()=>edit({},true)}>Key mask properties</button>
 {keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Properties · frame {k.frame}</button><button disabled={p.locked} onClick={()=>{const next=keys.filter(x=>x.frame!==k.frame);p.onChange({...(!next.length?v:{}),propertyKeys:next})}}>Delete</button></div>)}
 {!!keys.length&&<button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange({...v,propertyKeys:[]})}>Freeze properties</button>}
 {!m.brush&&<><label className="inline-setting">Path key easing<select disabled={p.locked||!m.keys.some(k=>k.frame===p.frame)} value={m.keys.find(k=>k.frame===p.frame)?.easing||'Linear'} onChange={e=>p.onChange({keys:m.keys.map(k=>k.frame===p.frame?{...k,easing:e.target.value}:k)})}>{['Linear','Hold','Ease in','Ease out','Ease in out'].map(x=><option key={x}>{x}</option>)}</select></label>
 {m.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Path · frame {k.frame}</button><button disabled={p.locked} onClick={()=>p.onChange({keys:m.keys.filter(x=>x.frame!==k.frame)})}>Delete</button></div>)}
 <div className="inspect-head">MASK TRACKING</div>
 {p.track?.frames.length?<><label className="inline-setting">Tracked feature<select value={point} disabled={p.locked} onChange={e=>setPoint(+e.target.value)}>{p.track.frames[0].points.map((_,i)=><option key={i} value={i}>Point {i+1}</option>)}</select></label><label className="inline-setting">Minimum confidence<input type="number" min="0" max="1" step=".05" value={confidence} disabled={p.locked} onChange={e=>setConfidence(Math.max(0,Math.min(1,+e.target.value)))}/></label><button className="wide-btn" disabled={p.locked||!p.inRange} onClick={()=>{try{p.onChange({trackKeys:maskTrackFromFrames(p.track!.frames,p.frame,point,p.width,p.height,confidence),trackingEnabled:true})}catch(e){p.onError(e instanceof Error?e.message:String(e))}}}>Attach selected mask to track</button></>:<p className="inspect-hint">Track a feature in Flint Trace first.</p>}
 {!!m.trackKeys?.length&&<><label className="inline-setting">Tracking enabled ({m.trackKeys.length} samples)<input type="checkbox" checked={m.trackingEnabled!==false} disabled={p.locked} onChange={e=>p.onChange({trackingEnabled:e.target.checked})}/></label><button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange({trackKeys:[],trackingEnabled:false})}>Remove tracking</button></>}
 <p className="inspect-hint">Tracking applies composition-space translation from a recorded feature. Reposition or refine the mask if the footage is transformed.</p></>}
 </div>
}
