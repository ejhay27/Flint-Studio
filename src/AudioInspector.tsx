import React,{useState} from 'react';
import {normalizeBeatOptions,type BeatOptions,type BeatMode} from './beatDetection';
import type {Layer} from './workspace';
import {audioGainAt,audioPanAt} from './audio';
import {waveformWindow} from './audioUX';
import {placedBeats,type BeatFilter} from './beatSync';
export function AudioInspector({layer:l,fps,frame,seek,update,onKey,analyze,busy}:{layer:Layer;fps:number;frame:number;seek:(f:number)=>void;update:(p:Partial<Layer>)=>void;onKey:()=>void;analyze:(options:BeatOptions)=>void;busy:boolean}){
 const [options,setOptions]=useState(()=>normalizeBeatOptions(l.beatOptions)),[markerFilter,setMarkerFilter]=useState<BeatFilter>('all'),[markerStrength,setMarkerStrength]=useState(0);
 const markers=placedBeats(l,fps,markerFilter,markerStrength),previousHit=markers.slice().reverse().find(h=>h.frame<frame-1e-6),nextHit=markers.find(h=>h.frame>frame+1e-6);
 const hits=(l.beatHits||[]).filter(h=>{const f=h.time*fps-(l.audioOffset||0);return f>=0&&f<l.duration});
 const local=Math.max(0,Math.min(l.duration-1,frame-l.start)),peaks=waveformWindow(l.peaks||[],l.audioDuration||0,l.audioOffset||0,l.duration,fps);
 const keys=[...(l.audioKeys||[])].sort((a,b)=>a.frame-b.frame);
 const previous=keys.filter(k=>k.frame<frame),prev=previous[previous.length-1],next=keys.find(k=>k.frame>frame);
 const inside=frame>=l.start&&frame<l.start+l.duration;
 const gain=inside?audioGainAt(l,frame):0,pan=audioPanAt(l,frame);
 const db=(v:number)=>v<=0?'−∞ dB':(20*Math.log10(v)).toFixed(1)+' dB';
 const fade=(v:number)=>Math.max(0,Math.min(l.duration,Math.round(v)||0));
 return <div className="audio-inspector">
  <div className="audio-wave-panel">
   <div className="audio-wave-heading"><strong>{l.name}</strong><span>{(l.duration/fps).toFixed(2)}s</span></div>
   <svg viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Audio waveform">
    <line x1="0" x2="300" y1="32" y2="32" stroke="#ffffff20"/>
    {peaks.map((v,i)=><line key={i} x1={(i+.5)*300/peaks.length} x2={(i+.5)*300/peaks.length} y1={32-28*v} y2={32+28*v} stroke="#a8b894" strokeWidth="1.8"/>)}
    {!!l.fadeIn&&<path d={`M0 64 L${fade(l.fadeIn)/l.duration*300} 0 L0 0 Z`} fill="#ffffff16"/>}
    {!!l.fadeOut&&<path d={`M300 64 L${300-fade(l.fadeOut)/l.duration*300} 0 L300 0 Z`} fill="#ffffff16"/>}
    {keys.filter(k=>k.frame>=l.start&&k.frame<l.start+l.duration).map(k=><line key={k.frame} x1={(k.frame-l.start)/l.duration*300} x2={(k.frame-l.start)/l.duration*300} y1="0" y2="64" stroke="#e1d5bd" strokeDasharray="2 3"/>)}
    {hits.map((h,i)=>{const x=(h.time*fps-(l.audioOffset||0))/l.duration*300;return <line key={i} x1={x} x2={x} y1="0" y2="13" stroke={h.kind==='bass'?'#90bdce':h.kind==='impact'?'#e1bb77':'#c2a9db'} strokeWidth="2"/>})}
    {inside&&<line x1={local/l.duration*300} x2={local/l.duration*300} y1="0" y2="64" stroke="#f1f1f1"/>}
    {!peaks.length&&<text x="150" y="36" textAnchor="middle" fill="#a1aab3" fontSize="11">Analyze to show waveform</text>}
   </svg>
   <label className="audio-scrub"><span>{(local/fps).toFixed(2)}s</span><input aria-label="Scrub audio clip" type="range" min="0" max={Math.max(0,l.duration-1)} step="1" value={local} onChange={e=>seek(l.start+Number(e.target.value))}/><span>{(l.duration/fps).toFixed(2)}s</span></label>
  </div>
  <div className="audio-readouts"><div><small>Gain at playhead</small><strong>{db(gain)}</strong></div><div><small>Pan at playhead</small><strong>{Math.abs(pan)<.01?'Center':Math.round(Math.abs(pan)*100)+'% '+(pan<0?'L':'R')}</strong></div></div>
  <label className="audio-slider"><span>Volume <b>{Math.round((l.volume??1)*100)}%</b></span><input aria-label="Volume" type="range" min="0" max="2" step=".01" disabled={l.locked} value={l.volume??1} onChange={e=>update({volume:Number(e.target.value)})}/></label>
  <label className="audio-slider"><span>Pan <b>{Math.round((l.pan||0)*100)}</b></span><input aria-label="Pan" type="range" min="-1" max="1" step=".01" disabled={l.locked} value={l.pan||0} onChange={e=>update({pan:Number(e.target.value)})}/></label>
  <div className="prop-grid"><label>Fade in (frames)<input aria-label="Fade in" type="number" min="0" max={l.duration} disabled={l.locked} value={l.fadeIn||0} onChange={e=>update({fadeIn:fade(Number(e.target.value))})}/></label><label>Fade out (frames)<input aria-label="Fade out" type="number" min="0" max={l.duration} disabled={l.locked} value={l.fadeOut||0} onChange={e=>update({fadeOut:fade(Number(e.target.value))})}/></label></div>
  <div className="audio-fade-presets">{[0,.25,.5,1].map(v=><button key={v} disabled={l.locked} onClick={()=>update({fadeIn:fade(v*fps),fadeOut:fade(v*fps)})}>{v?v+'s':'None'}</button>)}</div>
  <div className="keyframe-toolbar"><button aria-label="Previous audio key" disabled={!prev} onClick={()=>prev&&seek(prev.frame)}>Prev</button><button disabled={l.locked||!inside} onClick={onKey}>Key volume / pan</button><button aria-label="Next audio key" disabled={!next} onClick={()=>next&&seek(next.frame)}>Next</button></div>
  <div className="action-grid"><button disabled={l.locked||!keys.some(k=>k.frame===frame)} onClick={()=>update({audioKeys:keys.filter(k=>k.frame!==frame)})}>Remove key</button><button disabled={l.locked||!keys.length} onClick={()=>update({audioKeys:[]})}>Clear keys</button></div>
  <div className="auto-beat-controls">
   <div className="text-property-heading">Auto Beat</div>
   <label className="inline-setting">Detection mode<select aria-label="Auto Beat detection mode" disabled={busy} value={options.mode} onChange={e=>setOptions({...options,mode:e.target.value as BeatMode})}><option value="combined">Bass + impacts</option><option value="bass">Bass only</option><option value="impact">Non-bass impacts</option></select></label>
   <p className="inspect-hint">{options.mode==='bass'?'Find low-frequency kicks and bass hits.':options.mode==='impact'?'Find sudden mid/high-frequency loudness rises, without counting bass alone.':'Detect bass hits and non-bass impacts independently; merge nearby hits.'}</p>
   <label className="audio-slider"><span>Sensitivity <b>{Math.round(options.sensitivity*100)}%</b></span><input aria-label="Auto Beat sensitivity" type="range" min="0" max="1" step=".05" value={options.sensitivity} disabled={busy} onChange={e=>setOptions({...options,sensitivity:Number(e.target.value)})}/></label>
   <label className="inline-setting">Minimum gap (ms)<input aria-label="Minimum beat gap" type="number" min="60" max="500" step="10" disabled={busy} value={options.minGapMs} onChange={e=>setOptions(normalizeBeatOptions({...options,minGapMs:Number(e.target.value)}))}/></label>
   <button className="wide-btn auto-beat-action" disabled={busy||l.locked} onClick={()=>analyze(options)}>{busy?'Detecting hits…':'Auto Beat'}</button>
   {!!hits.length&&<div className="auto-beat-legend" aria-label="Detected beat types"><span data-kind="bass">Bass {hits.filter(h=>h.kind==='bass').length}</span><span data-kind="impact">Impact {hits.filter(h=>h.kind==='impact').length}</span><span data-kind="both">Both {hits.filter(h=>h.kind==='both').length}</span></div>}
   {!!(l.beatHits?.length||l.beats?.length)&&<div className="beat-marker-nav"><label className="inline-setting">Navigate markers<select aria-label="Marker type filter" value={markerFilter} onChange={e=>setMarkerFilter(e.target.value as BeatFilter)}><option value="all">All hits</option><option value="bass">Bass</option><option value="impact">Impact</option><option value="both">Combined</option></select></label><label className="audio-slider"><span>Strength filter <b>{Math.round(markerStrength*100)}%</b></span><input aria-label="Marker strength filter" type="range" min={0} max={1} step={.05} value={markerStrength} onChange={e=>setMarkerStrength(+e.target.value)}/></label><div className="action-grid"><button disabled={!previousHit} onClick={()=>previousHit&&seek(previousHit.frame)}>Previous hit</button><button disabled={!nextHit} onClick={()=>nextHit&&seek(nextHit.frame)}>Next hit</button></div><small>{markers.length} matching hits in trimmed clip</small></div>}
   <button className="wide-btn" disabled={l.locked||busy||!l.beats?.length} onClick={()=>update({beats:[],beatHits:[],bpm:0})}>Clear detected markers</button>
  </div>
 </div>;
}
