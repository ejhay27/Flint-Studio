import React from 'react';
import {CHANNELS,normalizeDisplacement,type Displacement} from './advancedCompositing';
export function DisplacementInspector({value,sourceOnly,targets,locked,onChange,onSourceOnly}:{value?:Displacement;sourceOnly?:boolean;targets:{id:string;name:string}[];locked:boolean;onChange:(v:Displacement|undefined)=>void;onSourceOnly:(v:boolean)=>void}){
 const patch=(p:Partial<Displacement>)=>onChange(normalizeDisplacement({...value,...p}));
 return <div className="inspect-section">
 <label className="inline-setting">Reference only<input type="checkbox" checked={!!sourceOnly} disabled={locked} onChange={e=>onSourceOnly(e.target.checked)}/></label>
 <label className="inline-setting">Displacement source<select disabled={locked} value={value?.sourceId||''} onChange={e=>e.target.value?patch({sourceId:e.target.value}):onChange(undefined)}><option value="">None</option>{targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
 {value&&<><label className="inline-setting">Enabled<input type="checkbox" checked={value.enabled} disabled={locked} onChange={e=>patch({enabled:e.target.checked})}/></label>{(['x','y'] as const).map(k=><label key={k} className="inline-setting">Displacement {k.toUpperCase()} (px)<input type="number" min="-2000" max="2000" step="1" value={value[k]} disabled={locked} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
 {(['channelX','channelY'] as const).map(k=><label key={k} className="inline-setting">{k==='channelX'?'Horizontal channel':'Vertical channel'}<select disabled={locked} value={value[k]} onChange={e=>patch({[k]:e.target.value})}>{CHANNELS.map(q=><option key={q}>{q}</option>)}</select></label>)}
 <label className="inline-setting">Edges<select disabled={locked} value={value.edge} onChange={e=>patch({edge:e.target.value as Displacement['edge']})}><option value="transparent">Transparent</option><option value="clamp">Clamp</option><option value="repeat">Repeat</option></select></label></>}
 <p className="inspect-hint">GPU displacement uses the source's raw rendered content in the same compositing scope, not its post-effects result. Reference-only layers remain available for mattes and displacement; keep their visibility enabled.</p></div>
}
