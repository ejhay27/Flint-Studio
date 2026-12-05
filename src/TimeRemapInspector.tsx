import React from 'react';
import {videoSourceFrame,type SpeedRamp} from './retiming';
import {normalizeTimeRemap,remapSource,setTimeKey,MAX_TIME_KEYS,type TimeRemap,type TimeKey} from './timeRemap';
type Props={ramp?:SpeedRamp;rate:number;inPoint:number;duration:number;localFrame:number;fps:number;locked:boolean;onChange:(r:SpeedRamp)=>void;onError:(s:string)=>void;onSeek:(f:number)=>void};
export function TimeRemapInspector(p:Props){
 const base=p.ramp||{from:p.rate,to:p.rate,span:Math.max(1,p.duration),offset:0},t=base.remap,local=Math.max(0,Math.min(p.duration-1,Math.round(p.localFrame))),frame=base.offset+local;
 const first=videoSourceFrame(0,p.inPoint,p.rate,p.ramp),last=videoSourceFrame(Math.max(0,p.duration-1),p.inPoint,p.rate,p.ramp);
 const apply=(v:TimeRemap)=>{if(!p.locked)p.onChange({...base,remap:normalizeTimeRemap(v)})};
 const init=(reverse=false)=>apply({sampling:'nearest',sourceFps:p.fps,keys:[{frame:base.offset,source:reverse?last:first,easing:'linear'},...(p.duration>1?[{frame:base.offset+p.duration-1,source:reverse?first:last,easing:'linear' as const}]:[])]});
 const edit=(k:TimeKey)=>{if(!t)return;try{apply(setTimeKey(t,k))}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 if(!t)return <div className="action-grid"><button disabled={p.locked} onClick={()=>init()}>Enable source-time keys</button><button disabled={p.locked||p.duration<2} onClick={()=>init(true)}>Reverse clip</button></div>;
 const value=remapSource(t,frame),inside=p.localFrame>=0&&p.localFrame<p.duration,keys=t.keys,hi=Math.max(1,...keys.map(k=>k.source)),lo=Math.min(...keys.map(k=>k.source)),x=(f:number)=>12+256*(f-base.offset)/Math.max(1,p.duration-1),y=(s:number)=>88-76*(s-lo)/Math.max(1,hi-lo);
 const path=keys.slice(1).reduce((d,b,i)=>{const a=keys[i],dx=(x(b.frame)-x(a.frame))/3;return d+(a.easing==='hold'?' H '+x(b.frame)+' V '+y(b.source):a.easing==='smooth'?' C '+(x(a.frame)+dx)+' '+y(a.source)+' '+(x(b.frame)-dx)+' '+y(b.source)+' '+x(b.frame)+' '+y(b.source):' L '+x(b.frame)+' '+y(b.source))},'M '+x(keys[0].frame)+' '+y(keys[0].source));
 return <div className="inspect-section">
 <svg role="img" aria-label="Source time curve" viewBox="0 0 280 104" style={{width:'100%',background:'#242831',borderRadius:6,overflow:'hidden'}}><path d={path} fill="none" stroke="#a4bdff" strokeWidth="2"/><line x1={x(frame)} x2={x(frame)} y1="8" y2="92" stroke="#fff" opacity=".4" strokeDasharray="3 3"/>{keys.map(k=><circle key={k.frame} cx={x(k.frame)} cy={y(k.source)} r="4" fill="#a4bdff"/>)}</svg>
 <label className="inline-setting">Source time (s)<input type="number" step=".01" min="0" disabled={p.locked||!inside} value={Math.round(value/p.fps*1000)/1000} onChange={e=>edit({frame,source:+e.target.value*p.fps,easing:keys.find(k=>k.frame===frame)?.easing||'linear'})}/></label>
 <div className="action-grid"><button disabled={p.locked||!inside||keys.length>=MAX_TIME_KEYS&&!keys.some(k=>k.frame===frame)} onClick={()=>edit({frame,source:value,easing:'linear'})}>Key source time</button><button disabled={p.locked||!inside} onClick={()=>edit({frame,source:value,easing:'hold'})}>Hold from here</button></div>
 {keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame-base.offset)}>{Math.round(k.frame-base.offset)}f · {(k.source/p.fps).toFixed(2)}s</button><select aria-label="Source time interpolation" disabled={p.locked} value={k.easing} onChange={e=>edit({...k,easing:e.target.value as TimeKey['easing']})}><option value="linear">Linear</option><option value="smooth">Smooth</option><option value="hold">Hold</option></select><button disabled={p.locked||keys.length<=1} onClick={()=>apply({...t,keys:keys.filter(q=>q.frame!==k.frame)})}>Delete</button></div>)}
 <label className="inline-setting">Frame sampling<select disabled={p.locked} value={t.sampling} onChange={e=>apply({...t,sampling:e.target.value as TimeRemap['sampling']})}><option value="nearest">Normal</option><option value="blend">Frame blend (export)</option></select></label>
 {t.sampling==='blend'&&<label className="inline-setting">Source FPS<input type="number" min="1" max="240" step=".001" disabled={p.locked} value={t.sourceFps} onChange={e=>apply({...t,sourceFps:+e.target.value})}/></label>}
 <button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange({...base,remap:undefined})}>Disable source-time remap</button>
 <p className="inspect-hint">Source keys override the speed curve. Decreasing values play backward; hold keys freeze until the next key. Frame blending is export-only and assumes the selected constant source FPS.</p>
 </div>
}
