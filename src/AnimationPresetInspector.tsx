import {PRESET_DESCRIPTIONS} from './demoPresets';
import React,{useState} from 'react';
import {defaultPreset,normalizePreset,normalizeSavedPresets,PRESET_LABELS,PRESET_SLOTS,presetsFor,type AnimationPreset,type AnimationPresets,type PresetSlot,type PresetName,type SavedPreset} from './animationPresets';
type Props={value?:AnimationPresets;locked:boolean;selectionCount:number;onApply:(slot:PresetSlot,preset:AnimationPreset|undefined,batch:boolean)=>void;onError:(s:string)=>void;onPreview:(slot:PresetSlot,preset:AnimationPreset,batch:boolean)=>void};
const STORAGE='flint.animation-presets.v1';
function load():SavedPreset[]{try{return normalizeSavedPresets(JSON.parse(localStorage.getItem(STORAGE)||'[]'))}catch{return []}}
export function AnimationPresetInspector(p:Props){
 const [slot,setSlot]=useState<PresetSlot>('entrance'),[chosen,setChosen]=useState<PresetName>('fade'),[draft,setDraft]=useState<AnimationPreset>(defaultPreset('fade')),[batch,setBatch]=useState(false),[saved,setSaved]=useState<SavedPreset[]>(load),[label,setLabel]=useState('');
 const current=p.value?.[slot];
 const edit=(v:Partial<AnimationPreset>)=>setDraft(d=>normalizePreset({...d,...v},slot)||d);
 const changeSlot=(s:PresetSlot)=>{setSlot(s);const value=p.value?.[s]||defaultPreset(presetsFor(s)[0]);setChosen(value.name);setDraft(value)};
 const persist=(next:SavedPreset[])=>{try{localStorage.setItem(STORAGE,JSON.stringify(next));setSaved(next)}catch{p.onError('Could not save the preset on this device.')}};
 return <div className="inspect-section">
 <div className="action-grid">{PRESET_SLOTS.map(s=><button key={s} aria-pressed={slot===s} onClick={()=>changeSlot(s)}>{s==='entrance'?'Entrance':s==='exit'?'Exit':'Loop'}</button>)}</div>
 <label className="inline-setting">Animation<select value={chosen} disabled={p.locked} onChange={e=>{const name=e.target.value as PresetName;setChosen(name);setDraft({...draft,name})}}>{presetsFor(slot).map(n=><option key={n} value={n}>{PRESET_LABELS[n]}</option>)}</select></label>
 <p className="motion-preset-description">{PRESET_DESCRIPTIONS[draft.name]}</p><button className="wide-btn" onClick={()=>p.onPreview(slot,draft,batch)}>Preview animation</button><label className="inline-setting">{slot==='loop'?'Period (s)':'Duration (s)'}<input type="number" min=".05" max="120" step=".05" disabled={p.locked} value={draft.duration} onChange={e=>edit({duration:+e.target.value})}/></label>
 <label className="inline-setting">Strength (%)<input type="number" min="0" max="300" step="5" disabled={p.locked} value={draft.strength} onChange={e=>edit({strength:+e.target.value})}/></label>
 {slot!=='loop'&&<label className="inline-setting">Easing<select value={draft.easing} disabled={p.locked} onChange={e=>edit({easing:e.target.value as AnimationPreset['easing']})}>{['Linear','Ease in','Ease out','Ease in out'].map(n=><option key={n}>{n}</option>)}</select></label>}
 {p.selectionCount>1&&<label className="inline-setting">Apply to selected layers ({p.selectionCount})<input type="checkbox" checked={batch} disabled={p.locked} onChange={e=>setBatch(e.target.checked)}/></label>}
 <button className="wide-btn" disabled={p.locked} onClick={()=>p.onApply(slot,draft,batch)}>Apply {PRESET_LABELS[draft.name]}</button>
 {current&&<div className="key-row"><span>Applied: {PRESET_LABELS[current.name]}</span><button disabled={p.locked} onClick={()=>{setChosen(current.name);setDraft(current)}}>Edit</button><button disabled={p.locked} onClick={()=>p.onApply(slot,{...current,enabled:!current.enabled},batch)}>{current.enabled?'Disable':'Enable'}</button><button disabled={p.locked} onClick={()=>p.onApply(slot,undefined,batch)}>Remove</button></div>}
 <label className="inline-setting">Template name<input value={label} maxLength={60} placeholder="My animation" onChange={e=>setLabel(e.target.value)}/></label>
 <button className="wide-btn" disabled={!label.trim()||saved.length>=40} onClick={()=>{persist([...saved,{label:label.trim(),slot,preset:draft}]);setLabel('')}}>Save custom template</button>
 {saved.filter(s=>s.slot===slot).map((s,i)=><div key={i} className="key-row"><button onClick={()=>{setChosen(s.preset.name);setDraft(s.preset)}}>{s.label}</button><button onClick={()=>persist(saved.filter(x=>x!==s))}>Delete</button></div>)}
 <p className="inspect-hint">Presets layer on top of transform keys and drivers. Entrance and exit follow the clip edges. Saved templates stay on this device.</p>
 </div>
}
