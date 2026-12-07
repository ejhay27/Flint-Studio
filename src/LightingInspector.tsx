import React,{useState} from 'react';
import {createLight,defaultLighting,normalizeLighting,lightAt,setLightKey,rigPreset,normalizeSurface,type LightingRig,type SceneLight,type LightValues,type LightKind,type SurfaceMaterial} from './lighting';
export function LightingInspector({value,frame,onChange,onSeek,onError}:{value?:LightingRig;frame:number;onChange:(r:LightingRig|undefined)=>void;onSeek:(f:number)=>void;onError:(s:string)=>void}){
 const [selected,setSelected]=useState(''),r=value||defaultLighting(),l=r.lights.find(x=>x.id===selected)||r.lights[0],v=l?lightAt(l,frame):undefined;
 const patch=(p:Partial<LightingRig>)=>onChange(normalizeLighting({...r,...p}));
 const update=(a:SceneLight)=>patch({lights:r.lights.map(x=>x.id===a.id?a:x)});
 const edit=(a:Partial<LightValues>,force=false)=>{if(!l)return;try{update(force||l.keys.length?setLightKey(l,Math.round(frame),a):{...l,...a})}catch(e){onError(e instanceof Error?e.message:String(e))}};
 if(!value)return <button className="wide-btn" onClick={()=>onChange(r)}>Enable scene lighting</button>;
 return <div className="inspect-section">
 <label className="inline-setting">Custom lighting<input type="checkbox" checked={r.enabled} onChange={e=>patch({enabled:e.target.checked})}/></label>
 <div className="action-grid">{(['studio','dramatic','outdoor'] as const).map(n=><button key={n} onClick={()=>{if(r.lights.some(x=>x.keys.length)&&!window.confirm('Replace existing light rig and its keys?'))return;onChange(rigPreset(n));setSelected('')}}>{n==='studio'?'Three-point':n==='dramatic'?'Dramatic':'Outdoor'}</button>)}</div>
 {([['Ambient','ambient',0,5,.05],['Hemisphere','hemisphere',0,5,.05],['Reflection','reflection',0,3,.05],['Fog density','fog',0,.01,.0001]] as const).map(([label,k,min,max,step])=><label className="inline-setting" key={k}>{label}<input type="number" min={min} max={max} step={step} value={r[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
 {(['ambientColor','groundColor','fogColor'] as const).map(k=><label className="inline-setting" key={k}>{k==='ambientColor'?'Sky / ambient':k==='groundColor'?'Ground':'Fog color'}<input type="color" value={r[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}
 <label className="inline-setting">Reflection environment<select value={r.environment} onChange={e=>patch({environment:e.target.value as LightingRig['environment']})}><option value="none">None</option><option value="studio">Studio</option><option value="outdoor">Outdoor</option></select></label>
 <label className="inline-setting">Shadow resolution<select value={r.shadowSize} onChange={e=>patch({shadowSize:+e.target.value as LightingRig['shadowSize']})}>{[256,512,1024].map(n=><option key={n}>{n}</option>)}</select></label>
 <div className="action-grid">{(['directional','point','spot'] as LightKind[]).map(k=><button key={k} disabled={r.lights.length>=6} onClick={()=>{const n=createLight(crypto.randomUUID(),k);patch({lights:[...r.lights,n]});setSelected(n.id)}}>+ {k}</button>)}</div>
 <label className="inline-setting">Light<select value={l?.id||''} onChange={e=>setSelected(e.target.value)}>{r.lights.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
 {l&&v&&<><label className="inline-setting">Name<input value={l.name} maxLength={60} onChange={e=>update({...l,name:e.target.value})}/></label><label className="inline-setting">Enabled<input type="checkbox" checked={l.enabled} onChange={e=>update({...l,enabled:e.target.checked})}/></label><label className="inline-setting">Color<input type="color" value={l.color} onChange={e=>update({...l,color:e.target.value})}/></label>
 {(['x','y','z','intensity',...(l.kind==='point'?['distance']:l.kind==='spot'?['tx','ty','tz','distance','angle','penumbra']:['tx','ty','tz'])] as (keyof LightValues)[]).map(k=><label key={k} className="inline-setting">{k==='tx'?'Target X':k==='ty'?'Target Y':k==='tz'?'Target Z':k}<input type="number" step={k==='intensity'&&l.kind==='directional'||k==='penumbra'?.05:1} value={Math.round(v[k]*100)/100} onChange={e=>edit({[k]:+e.target.value})}/></label>)}
 {l.kind!=='point'&&<label className="inline-setting">Cast shadow<input type="checkbox" checked={l.shadow} onChange={e=>update({...l,shadow:e.target.checked})}/></label>}
 <label className="inline-setting">Key easing<select value={l.easing} onChange={e=>update({...l,easing:e.target.value as SceneLight['easing']})}><option value="linear">Linear</option><option value="smooth">Smooth</option><option value="hold">Hold</option></select></label>
 <button className="wide-btn" onClick={()=>edit({},true)}>Key light at playhead</button>
 {l.keys.map(k=><div className="key-row" key={k.frame}><button onClick={()=>onSeek(k.frame)}>Light · {k.frame}f</button><button onClick={()=>update({...l,...(l.keys.length===1?v:{}),keys:l.keys.filter(q=>q.frame!==k.frame)})}>Delete key</button></div>)}
 <button className="wide-btn" onClick={()=>patch({lights:r.lights.filter(x=>x.id!==l.id)})}>Remove light</button></>}
 <p className="inspect-hint">Scene-wide lights and absolute timeline keys. One shadow caster is rendered for mobile performance. Fog is depth haze, not volumetric scattering. Lighting affects lit materials; isolated compositing passes do not share shadows.</p>
 </div>
}
export function SurfaceInspector({value,locked,roughness,metalness,onChange}:{value?:SurfaceMaterial;locked:boolean;roughness?:number;metalness?:number;onChange:(v:SurfaceMaterial|undefined)=>void}){
 const v=value||normalizeSurface({roughness,metalness})!,patch=(p:Partial<SurfaceMaterial>)=>onChange(normalizeSurface({...v,...p}));
 if(!value)return <button className="wide-btn" disabled={locked} onClick={()=>onChange(v)}>Enable material controls</button>;
 return <div className="inspect-section">{(['lit','castShadow','receiveShadow'] as const).map(k=><label className="inline-setting" key={k}>{k}<input type="checkbox" checked={v[k]} disabled={locked} onChange={e=>patch({[k]:e.target.checked})}/></label>)}
 {(['roughness','metalness','reflection','emission','clearcoat'] as const).map(k=><label key={k} className="inline-setting">{k}<input type="number" min="0" max={k==='reflection'?3:k==='emission'?5:1} step=".05" disabled={locked} value={v[k]} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
 <label className="inline-setting">Emissive color<input type="color" value={v.emissive} disabled={locked} onChange={e=>patch({emissive:e.target.value})}/></label><button className="wide-btn" disabled={locked} onClick={()=>onChange(undefined)}>Reset material</button></div>
}
