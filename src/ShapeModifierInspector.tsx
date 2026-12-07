import React from 'react';
import {MODIFIER_TYPES,MAX_MODIFIERS,MAX_MODIFIER_KEYS,defaultModifier,normalizeModifiers,modifierAt,keyModifier,type ShapeModifier,type ModifierValues,type ModifierType} from './shapeModifiers';
const titles:Record<ModifierType,string>={repeat:'Repeater',twist:'Twist',pucker:'Pucker / Bloat',zigzag:'Zigzag',offset:'Offset path'};
type Props={modifiers:ShapeModifier[];frame:number;inRange:boolean;locked:boolean;onChange:(mods:ShapeModifier[])=>void;onSeek:(frame:number)=>void;onError:(s:string)=>void};
export function ShapeModifierInspector(p:Props){
 const list=p.modifiers,apply=(next:ShapeModifier[])=>{if(!p.locked)p.onChange(normalizeModifiers(next))};
 const patch=(i:number,v:Partial<ShapeModifier>)=>apply(list.map((m,j)=>i===j?{...m,...v}:m));
 const move=(i:number,d:number)=>{const next=[...list];[next[i],next[i+d]]=[next[i+d],next[i]];apply(next)};
 return <div className="inspect-section">
 <label className="inline-setting">Add modifier<select aria-label="Add shape modifier" value="" disabled={p.locked||list.length>=MAX_MODIFIERS} onChange={e=>{if(e.target.value)apply([...list,defaultModifier(e.target.value as ModifierType,crypto.randomUUID())])}}><option value="">Choose…</option>{MODIFIER_TYPES.map(m=><option key={m} value={m}>{titles[m]}</option>)}</select></label>
 {list.map((m,i)=>{const v=modifierAt(m,p.frame);
 const edit=(v:ModifierValues,force=false)=>{try{if((force||m.keys.length)&&!p.inRange)throw Error('Move the playhead inside this layer.');patch(i,force||m.keys.length?keyModifier(m,p.frame,v):v)}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 const fields: (keyof ModifierValues)[]=m.type==='repeat'?['count','x','y','rotation','scale']:m.type==='zigzag'?['amount','count']:['amount'];
 return <div key={m.id} className="inspect-section">
 <label className="inline-setting">{titles[m.type]}<input type="checkbox" checked={m.enabled} disabled={p.locked} onChange={e=>patch(i,{enabled:e.target.checked})}/></label>
 <div className="action-grid"><button disabled={p.locked||i===0} onClick={()=>move(i,-1)}>Move up</button><button disabled={p.locked||i===list.length-1} onClick={()=>move(i,1)}>Move down</button><button disabled={p.locked} onClick={()=>apply(list.filter((_,j)=>i!==j))}>Remove</button></div>
 {fields.map(k=><label className="inline-setting" key={k}>{k==='count'?(m.type==='repeat'?'Copies':'Peaks per segment'):k==='x'?'Spacing X':k==='y'?'Spacing Y':k==='scale'?'Scale per copy (%)':k==='rotation'?'Rotation per copy (°)':m.type==='twist'?'Twist (°)':m.type==='pucker'?'Pucker (+) / bloat (-)':'Amount'}<input type="number" min={k==='count'?1:k==='scale'?10:-360} max={k==='count'?16:k==='scale'?200:360} value={Math.round(v[k]*100)/100} disabled={p.locked} onChange={e=>edit({...v,[k]:+e.target.value})}/></label>)}
 <label className="inline-setting">Easing<select value={m.easing} disabled={p.locked} onChange={e=>patch(i,{easing:e.target.value})}>{['Linear','Ease in','Ease out','Ease in out'].map(x=><option key={x}>{x}</option>)}</select></label>
 <button className="wide-btn" disabled={p.locked||!p.inRange||m.keys.length>=MAX_MODIFIER_KEYS&&!m.keys.some(k=>k.frame===p.frame)} onClick={()=>edit(v,true)}>Add modifier keyframe</button>
 {m.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>p.onSeek(k.frame)}>Frame {k.frame}</button><button disabled={p.locked} onClick={()=>{const keys=m.keys.filter(x=>x.frame!==k.frame);patch(i,{...(!keys.length?v:{}),keys})}}>Delete</button></div>)}
 {!!m.keys.length&&<button className="wide-btn" disabled={p.locked} onClick={()=>patch(i,{...v,keys:[]})}>Freeze modifier</button>}
 </div>})}
 <p className="inspect-hint">Modifiers run top to bottom before trim and stroke. Copies and zigzag detail are bounded by the 256-anchor geometry budget. Offset and twist are approximate deformations.</p>
 </div>
}
