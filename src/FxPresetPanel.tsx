import React,{useState} from 'react';
import type {FxPreset,FxTiming,FxStack} from './fxStackPresets';
type Props={presets:FxPreset[];clipboard:FxStack|null;hasEffects:boolean;locked:boolean;onCopy:()=>void;onSave:(name:string)=>boolean;onPaste:(timing:FxTiming,replace:boolean)=>void;onApply:(preset:FxPreset,timing:FxTiming,replace:boolean)=>void;onRename:(id:string,name:string)=>boolean;onDelete:(id:string)=>boolean};
export function FxPresetPanel(p:Props){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(''),[timing,setTiming]=useState<FxTiming>('fit'),[replace,setReplace]=useState(false),[name,setName]=useState(''),[rename,setRename]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
 const preset=p.presets.find(q=>q.id===selected);
 return <div className="fx-preset-panel">
 <div className="fx-preset-quick"><button disabled={!p.hasEffects} onClick={p.onCopy}>Copy stack</button><button disabled={!p.clipboard||p.locked} onClick={()=>p.onPaste(timing,replace)}>Paste stack</button><button aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Presets &amp; timing</button></div>
 {open&&<div className="fx-preset-body">
 <label>Timing<select aria-label="FX preset timing" value={timing} onChange={e=>setTiming(e.target.value as FxTiming)}><option value="fit">Fit clip duration</option><option value="seconds">Preserve seconds</option><option value="frames">Preserve frame offsets</option></select></label>
 <label>Apply mode<select aria-label="FX preset apply mode" value={replace?'replace':'append'} onChange={e=>setReplace(e.target.value==='replace')}><option value="append">Append effects</option><option value="replace">Replace stack</option></select></label>
 <small>{timing==='fit'?'Scale animation timing to the target clip.':timing==='seconds'?'Keep the original animation speed across frame rates.':'Keep the original number of frames.'} {replace?'Existing effects will be replaced.':''}</small>
 <label>Saved preset<select aria-label="Saved FX preset" value={selected} onChange={e=>{setSelected(e.target.value);setRename(false);setConfirmDelete(false)}}><option value="">Choose preset…</option>{p.presets.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select></label>
 {preset&&<><small>{preset.effects.length} effects · {preset.relative?(preset.duration/preset.fps).toFixed(2)+'s source':'Legacy absolute keyframes; timing unchanged'}</small><div className="fx-preset-quick"><button disabled={p.locked} onClick={()=>p.onApply(preset,timing,replace)}>Apply preset</button><button onClick={()=>{setRename(true);setName(preset.name);setConfirmDelete(false)}}>Rename</button><button onClick={()=>{setConfirmDelete(true);setRename(false)}}>Delete</button></div></>}
 {confirmDelete&&preset&&<div className="fx-preset-quick"><span>Delete {preset.name}?</span><button onClick={()=>{if(p.onDelete(preset.id)){setSelected('');setConfirmDelete(false)}}}>Confirm delete</button><button onClick={()=>setConfirmDelete(false)}>Cancel</button></div>}
 <label>{rename?'New name':'Preset name'}<input aria-label="FX preset name" maxLength={80} placeholder="Name your effect stack" value={name} onChange={e=>setName(e.target.value)}/></label>
 {rename&&preset?<div className="fx-preset-quick"><button disabled={!name.trim()} onClick={()=>{if(p.onRename(preset.id,name)){setRename(false);setName('')}}}>Save name</button><button onClick={()=>{setRename(false);setName('')}}>Cancel</button></div>:<button disabled={!p.hasEffects||!name.trim()} onClick={()=>{if(p.onSave(name))setName('')}}>Save current stack</button>}
 <small>{p.presets.length}/64 local presets</small>
 </div>}
 </div>;
}
