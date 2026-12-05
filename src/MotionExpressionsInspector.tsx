import React from 'react';
import {defaultDriver,normalizeExpressions,MOTION_PROPERTIES,MAX_DRIVERS,type MotionDriver,type MotionExpressions} from './motionExpressions';
type Props={value?:MotionExpressions;locked:boolean;targets:{id:string;name:string}[];onChange:(v:MotionExpressions|undefined)=>void};
export function MotionExpressionsInspector(p:Props){
 const s=p.value||{loop:'none',drivers:[]} as MotionExpressions;
 const apply=(v:MotionExpressions)=>{if(!p.locked)p.onChange(normalizeExpressions(v))};
 const patch=(i:number,d:Partial<MotionDriver>)=>apply({...s,drivers:s.drivers.map((v,j)=>i===j?{...v,...d}:v)});
 const move=(i:number,n:number)=>{const a=[...s.drivers];[a[i],a[i+n]]=[a[i+n],a[i]];apply({...s,drivers:a})};
 return <div className="inspect-section">
 <label className="inline-setting">Transform loop<select value={s.loop} disabled={p.locked} onChange={e=>apply({...s,loop:e.target.value as MotionExpressions['loop']})}><option value="none">None</option><option value="cycle">Cycle</option><option value="pingpong">Ping pong</option></select></label>
 <label className="inline-setting">Add driver<select aria-label="Add motion driver" value="" disabled={p.locked||s.drivers.length>=MAX_DRIVERS} onChange={e=>{if(e.target.value)apply({...s,drivers:[...s.drivers,defaultDriver(e.target.value as MotionDriver['kind'],crypto.randomUUID())]})}}><option value="">Choose…</option><option value="oscillate">Oscillation</option><option value="wiggle">Wiggle</option><option value="link">Link property</option><option value="lookAt">Look at layer</option></select></label>
 {s.drivers.map((d,i)=><div key={d.id} className="inspect-section">
 <label className="inline-setting">{{oscillate:'Oscillation',wiggle:'Wiggle',link:'Property link',lookAt:'Look at'}[d.kind]}<input type="checkbox" checked={d.enabled} disabled={p.locked} onChange={e=>patch(i,{enabled:e.target.checked})}/></label>
 <div className="action-grid"><button disabled={p.locked||i===0} onClick={()=>move(i,-1)}>Move up</button><button disabled={p.locked||i===s.drivers.length-1} onClick={()=>move(i,1)}>Move down</button><button disabled={p.locked} onClick={()=>apply({...s,drivers:s.drivers.filter((_,j)=>j!==i)})}>Remove</button></div>
 {d.kind!=='lookAt'&&<label className="inline-setting">Property<select value={d.property} disabled={p.locked} onChange={e=>patch(i,{property:e.target.value as MotionDriver['property']})}>{MOTION_PROPERTIES.map(k=><option key={k}>{k}</option>)}</select></label>}
 {(d.kind==='link'||d.kind==='lookAt')&&<><label className="inline-setting">Target layer<select value={d.targetId} disabled={p.locked} onChange={e=>patch(i,{targetId:e.target.value})}><option value="">None</option>{p.targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}{d.targetId&&!p.targets.some(t=>t.id===d.targetId)&&<option value={d.targetId}>Unavailable target</option>}</select></label>{d.kind==='link'&&<label className="inline-setting">Source property<select value={d.sourceProperty} disabled={p.locked} onChange={e=>patch(i,{sourceProperty:e.target.value as MotionDriver['sourceProperty']})}>{MOTION_PROPERTIES.map(k=><option key={k}>{k}</option>)}</select></label>}</>}
 {((d.kind==='oscillate'?['amplitude','frequency','phase']:d.kind==='wiggle'?['amplitude','frequency','phase','seed']:d.kind==='link'?['multiplier','offset']:['offset']) as (keyof Pick<MotionDriver,'amplitude'|'frequency'|'phase'|'seed'|'multiplier'|'offset'>)[]).map(k=><label key={k} className="inline-setting">{k==='frequency'?'Frequency (Hz)':k==='phase'?'Phase (°)':k==='offset'&&d.kind==='lookAt'?'Angle offset (°)':k[0].toUpperCase()+k.slice(1)}<input type="number" step={k==='frequency'||k==='multiplier'?'.1':'1'} value={d[k]} disabled={p.locked} onChange={e=>patch(i,{[k]:+e.target.value})}/></label>)}
 </div>)}
 <p className="inspect-hint">Drivers run in order after motion paths. Links read the target’s local animation before its own links, preventing dependency loops. Targets must share the same parent. Loop repeats transform keyframes after the last key.</p>
 </div>;
}
