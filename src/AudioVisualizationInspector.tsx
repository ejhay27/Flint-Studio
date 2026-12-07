import React from 'react';
import {normalizeVisualizer,normalizeFrequencySync,type Visualizer,type FrequencySync} from './audioVisualization';
type Target={id:string;name:string;ready:boolean};
export function AudioVisualizerInspector({value,targets,locked,onChange}:{value:Visualizer;targets:Target[];locked:boolean;onChange:(p:Visualizer)=>void}){
 const patch=(v:Partial<Visualizer>)=>onChange(normalizeVisualizer({...value,...v})!);
 return <div className="inspect-section"><label className="inline-setting">Audio source<select disabled={locked} value={value.sourceId} onChange={e=>patch({sourceId:e.target.value})}>{targets.map(t=><option key={t.id} value={t.id}>{t.name}{t.ready?'':' (analyze first)'}</option>)}</select></label><label className="inline-setting">Style<select disabled={locked} value={value.mode} onChange={e=>patch({mode:e.target.value as Visualizer['mode']})}><option value="bars">Spectrum bars</option><option value="waveform">Waveform</option><option value="radial">Radial bars</option><option value="ring">Spectrum ring</option></select></label>
 {(['color','endColor'] as const).map(k=><label key={k} className="inline-setting">{k==='color'?'Start color':'End color'}<input type="color" disabled={locked} value={value[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}
 {([['Gain','gain',0,5,.05],['Bars','count',8,48,1],['Line thickness','thickness',.5,16,.5],['Smoothing','smoothing',0,1,.05]] as const).map(([label,k,min,max,step])=><label className="inline-setting" key={k}>{label}<input type="number" disabled={locked} min={min} max={max} step={step} value={value[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
 {value.mode==='bars'&&<label className="inline-setting">Mirror bars<input type="checkbox" disabled={locked} checked={value.mirror} onChange={e=>patch({mirror:e.target.checked})}/></label>}
 <p className="inspect-hint">Visualizers follow the selected clip's source-time analysis, including trim and timeline movement.</p></div>
}
export function FrequencySyncInspector({value,targets,locked,onChange}:{value?:FrequencySync;targets:Target[];locked:boolean;onChange:(p:FrequencySync|undefined)=>void}){
 const source=targets.find(t=>t.ready);if(!value)return <button className="wide-btn" disabled={locked||!source} onClick={()=>onChange(normalizeFrequencySync({sourceId:source!.id}))}>Enable frequency response</button>;
 const patch=(p:Partial<FrequencySync>)=>onChange(normalizeFrequencySync({...value,...p}));
 return <div className="inspect-section"><div className="inspect-head">FREQUENCY RESPONSE</div><label className="inline-setting">Source<select disabled={locked} value={value.sourceId} onChange={e=>patch({sourceId:e.target.value})}>{targets.map(t=><option key={t.id} value={t.id}>{t.name}{t.ready?'':' (analyze first)'}</option>)}</select></label>
 <label className="inline-setting">Band<select disabled={locked} value={value.band} onChange={e=>patch({band:e.target.value as FrequencySync['band']})}>{['bass','mid','treble','all'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label className="inline-setting">Target<select disabled={locked} value={value.target} onChange={e=>patch({target:e.target.value as FrequencySync['target']})}>{['scale','rotation','opacity'].map(k=><option key={k}>{k}</option>)}</select></label>
 {(['amount','smoothing'] as const).map(k=><label key={k} className="inline-setting">{k}<input type="number" disabled={locked} min="0" max={k==='amount'?2:1} step=".05" value={value[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}<button className="wide-btn" disabled={locked} onClick={()=>onChange(undefined)}>Remove frequency response</button></div>
}
