import React from 'react';
import {defaultShapeFill,normalizeShapeFill,MAX_FILL_STOPS,type ShapeFill} from './shapeFill';
type Props={value?:ShapeFill;base:string;locked:boolean;onChange:(v:ShapeFill)=>void};
export function ShapeFillInspector({value,base,locked,onChange}:Props){
 const s=value||defaultShapeFill(base);
 const patch=(v:Partial<ShapeFill>)=>{if(!locked)onChange(normalizeShapeFill({...s,...v},base)!)};
 return <div className="inspect-section"><label className="inline-setting">Fill type<select aria-label="Shape fill type" value={s.mode} disabled={locked} onChange={e=>patch({mode:e.target.value as ShapeFill['mode']})}><option value="solid">Solid</option><option value="linear">Linear gradient</option><option value="radial">Radial gradient</option><option value="pattern">Pattern</option></select></label>
 {(s.mode==='linear'||s.mode==='radial')&&<>
 <div aria-label="Gradient preview" style={{height:26,borderRadius:4,background:'linear-gradient(90deg,'+s.stops.map(t=>t.color+' '+(t.at*100)+'%').join(',')+')'}}/>
 {s.stops.map((t,i)=><div key={i} className="prop-grid"><label>Color<input type="color" disabled={locked} value={t.color} onChange={e=>patch({stops:s.stops.map((v,j)=>j===i?{...v,color:e.target.value}:v)})}/></label><label>Position (%)<input type="number" min="0" max="100" disabled={locked} value={Math.round(t.at*100)} onChange={e=>patch({stops:s.stops.map((v,j)=>j===i?{...v,at:+e.target.value/100}:v)})}/></label><button disabled={locked||s.stops.length<=2} onClick={()=>patch({stops:s.stops.filter((_,j)=>i!==j)})}>Remove</button></div>)}
 <button className="wide-btn" disabled={locked||s.stops.length>=MAX_FILL_STOPS} onClick={()=>{let i=0;for(let j=1;j<s.stops.length-1;j++)if(s.stops[j+1].at-s.stops[j].at>s.stops[i+1].at-s.stops[i].at)i=j;const a=s.stops[i],b=s.stops[i+1];patch({stops:[...s.stops,{at:(a.at+b.at)/2,color:a.color}]})}}>Add gradient stop</button>
 {s.mode==='linear'?<label className="inline-setting">Angle (°)<input type="number" disabled={locked} value={s.angle} onChange={e=>patch({angle:+e.target.value})}/></label>:<>{(['centerX','centerY','radius'] as const).map(k=><label className="inline-setting" key={k}>{k==='radius'?'Radius (%)':k==='centerX'?'Center X (%)':'Center Y (%)'}<input type="number" disabled={locked} min={k==='radius'?1:-100} max={k==='radius'?300:100} value={s[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}</>}
 </>}
 {s.mode==='pattern'&&<><label className="inline-setting">Pattern<select value={s.pattern} disabled={locked} onChange={e=>patch({pattern:e.target.value as ShapeFill['pattern']})}>{['checker','dots','stripes'].map(x=><option key={x}>{x}</option>)}</select></label><label className="inline-setting">Tile size<input type="number" min="4" max="128" disabled={locked} value={s.size} onChange={e=>patch({size:+e.target.value})}/></label><label className="inline-setting">Foreground<input type="color" disabled={locked} value={s.foreground} onChange={e=>patch({foreground:e.target.value})}/></label><label className="inline-setting">Background<input type="color" disabled={locked} value={s.background} onChange={e=>patch({background:e.target.value})}/></label></>}
 </div>;
}
