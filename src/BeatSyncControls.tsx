import React,{useState} from 'react';
import {beatCutFrames,type BeatSync,type BeatFilter,type BeatShape,type PlacedBeat} from './beatSync';
type Props={value:BeatSync;hits:PlacedBeat[];start:number;duration:number;fps:number;locked:boolean;cutBlock?:string;bakeBlock?:string;onChange:(patch:Partial<BeatSync>)=>void;onMarkers:()=>void;onCut:(frames:number[])=>void;onBake:()=>void};
export function BeatSyncControls(p:Props){
 const [stride,setStride]=useState(1),[gap,setGap]=useState(3);
 const cuts=beatCutFrames(p.hits,p.start,p.duration,gap,stride),v=p.value;
 return <div className="beat-sync-controls">
 <label className="inline-setting">Transient type<select aria-label="Beat sync transient type" disabled={p.locked} value={v.filter||'all'} onChange={e=>p.onChange({filter:e.target.value as BeatFilter})}><option value="all">All detected hits</option><option value="bass">Bass and combined</option><option value="impact">Impact and combined</option><option value="both">Combined hits only</option></select></label>
 <label className="audio-slider"><span>Minimum strength <b>{Math.round((v.minStrength??0)*100)}%</b></span><input aria-label="Beat sync minimum strength" type="range" min={0} max={1} step={.05} disabled={p.locked} value={v.minStrength??0} onChange={e=>p.onChange({minStrength:+e.target.value})}/></label>
 <label className="inline-setting">Strength-weighted motion<input type="checkbox" disabled={p.locked} checked={!!v.weighted} onChange={e=>p.onChange({weighted:e.target.checked})}/></label>
 <label className="inline-setting">Decay curve<select aria-label="Beat sync decay curve" disabled={p.locked} value={v.shape||'linear'} onChange={e=>p.onChange({shape:e.target.value as BeatShape})}><option value="linear">Linear</option><option value="smooth">Smooth</option><option value="exponential">Fast falloff</option></select></label>
 <label className="inline-setting">Timing offset (ms)<input aria-label="Beat sync timing offset" type="number" min={-500} max={500} step={5} disabled={p.locked} value={v.offsetMs??0} onChange={e=>p.onChange({offsetMs:Math.max(-500,Math.min(500,+e.target.value||0))})}/></label>
 <small>{p.hits.filter(h=>h.frame>=p.start&&h.frame<p.start+p.duration).length} matching hits within clip</small>
 <button className="wide-btn" disabled={p.locked||!p.hits.length} onClick={p.onMarkers}>Add filtered timeline markers</button>
 <button className="wide-btn" disabled={p.locked||!p.hits.length||!!p.bakeBlock} onClick={p.onBake}>Bake keys and disable live sync</button>
 {p.bakeBlock&&<small>{p.bakeBlock}</small>}
 <div className="text-property-heading">Rhythmic cuts</div>
 <label className="inline-setting">Cut every<select aria-label="Cut beat interval" value={stride} onChange={e=>setStride(+e.target.value)}>{[1,2,3,4,8].map(n=><option key={n} value={n}>{n===1?'Matching hit':n+' hits'}</option>)}</select></label>
 <label className="inline-setting">Minimum clip (frames)<input aria-label="Beat cut minimum clip frames" type="number" min={1} max={120} value={gap} onChange={e=>setGap(Math.max(1,Math.min(120,Math.round(+e.target.value)||1)))}/></label>
 <button className="wide-btn" disabled={p.locked||!!p.cutBlock||!cuts.length||cuts.length>200} onClick={()=>p.onCut(cuts)}>Split at {cuts.length} {cuts.length===1?'hit':'hits'}</button>
 <small>{p.cutBlock||(cuts.length>200?'Reduce cut count to 200 or fewer.':'Splits only the selected clip. One undo restores it.')}</small>
 </div>
}
