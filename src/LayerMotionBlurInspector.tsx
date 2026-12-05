import React from 'react';
import {defaultLayerBlur,normalizeLayerBlur,type LayerBlur} from './layerMotionBlur';
export function LayerMotionBlurInspector({value,locked,onChange}:{value?:LayerBlur;locked:boolean;onChange:(v:LayerBlur|undefined)=>void}){
 const v=value||defaultLayerBlur(),patch=(p:Partial<LayerBlur>)=>onChange(normalizeLayerBlur({...v,...p}));
 if(!value)return <button className="wide-btn" disabled={locked} onClick={()=>onChange(v)}>Add motion blur</button>;
 return <div className="inspect-section">
 <label className="inline-setting">Enabled<input type="checkbox" checked={v.enabled} disabled={locked} onChange={e=>patch({enabled:e.target.checked})}/></label>
 <label className="inline-setting">Mode<select disabled={locked} value={v.mode} onChange={e=>patch({mode:e.target.value as LayerBlur['mode']})}><option value="motion">Follow animation</option><option value="directional">Directional</option><option value="rotation">Rotational</option></select></label>
 <label className="inline-setting">Shutter angle (°)<input type="number" min="0" max="360" step="15" disabled={locked} value={v.angle} onChange={e=>patch({angle:+e.target.value})}/></label>
 <label className="inline-setting">Shutter phase (°)<input type="number" min="-180" max="180" step="15" disabled={locked} value={v.phase} onChange={e=>patch({phase:+e.target.value})}/></label>
 {v.mode==='directional'&&<><label className="inline-setting">Travel per frame (px)<input type="number" min="0" max="1000" disabled={locked} value={v.distance} onChange={e=>patch({distance:+e.target.value})}/></label><label className="inline-setting">Direction (°)<input type="number" disabled={locked} value={v.direction} onChange={e=>patch({direction:+e.target.value})}/></label></>}
 {v.mode==='rotation'&&<label className="inline-setting">Rotation per frame (°)<input type="number" min="-720" max="720" disabled={locked} value={v.rotation} onChange={e=>patch({rotation:+e.target.value})}/></label>}
 <label className="inline-setting">Export samples<select disabled={locked} value={v.samples} onChange={e=>patch({samples:+e.target.value})}>{[2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
 <div className="action-grid"><button disabled={locked} onClick={()=>patch({mode:'motion',angle:180,phase:0,samples:4})}>Natural</button><button disabled={locked} onClick={()=>patch({mode:'motion',angle:360,phase:-90,samples:6})}>Long exposure</button><button disabled={locked} onClick={()=>patch({mode:'directional',angle:360,distance:80,direction:0,samples:6})}>Speed streak</button></div>
 <button className="wide-btn" disabled={locked} onClick={()=>onChange(undefined)}>Remove motion blur</button>
 <p className="inspect-hint">WebGL transform-only shutter. Preview uses at most four samples. Text glyph changes, video frames, masks and effects are evaluated at the current frame. Global export shutter is separate.</p>
 </div>
}
