import React from 'react';
import {defaultLens,normalizeCameraLens,lensAt,setLensKey,verticalFov,type CameraLens,type LensValues} from './cameraLens';
type Props={value?:CameraLens;frame:number;start:number;duration:number;height:number;locked:boolean;targets:{id:string;name:string}[];onChange:(v:CameraLens|undefined)=>void;onSeek:(f:number)=>void;onError:(s:string)=>void};
export function CameraLensInspector(p:Props){
 const v=p.value||defaultLens(p.height),s=lensAt(v,p.frame),inside=p.frame>=p.start&&p.frame<p.start+p.duration;
 const patch=(a:Partial<CameraLens>)=>p.onChange(normalizeCameraLens({...v,...a}));
 const edit=(a:Partial<LensValues>,force=false)=>{try{if(force||v.keys.length){if(!inside)throw Error('Seek inside the camera clip.');p.onChange(setLensKey(v,p.frame,a))}else patch(a)}catch(e){p.onError(e instanceof Error?e.message:String(e))}};
 if(!p.value)return <button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange(v)}>Enable physical lens</button>;
 return <div className="inspect-section">
 <label className="inline-setting">Physical lens<input type="checkbox" disabled={p.locked} checked={v.enabled} onChange={e=>patch({enabled:e.target.checked})}/></label>
 <p className="inspect-hint">Vertical FOV {verticalFov(v.sensorHeight,s.focalLength).toFixed(1)}° · overrides the conventional FOV when enabled.</p>
 <div className="action-grid">{[24,35,50,85].map(n=><button key={n} disabled={p.locked} onClick={()=>edit({focalLength:n})}>{n} mm</button>)}</div>
 {([['Focal length (mm)','focalLength',8,300,1],['Aperture (f-number)','aperture',.7,32,.1],['Focus distance (scene units)','focusDistance',.1,50000,1],['Lens distortion','distortion',-.5,.5,.01],['Blur limit (px)','blurRadius',0,32,1]] as const).map(([label,k,min,max,step])=><label key={k} className="inline-setting">{label}<input type="number" min={min} max={max} step={step} value={Math.round(s[k]*100)/100} disabled={p.locked} onChange={e=>edit({[k]:+e.target.value})}/></label>)}
 {([['Sensor height (mm)','sensorHeight',4,70,1],['Aperture blades','blades',3,12,1],['Anamorphic bokeh','anamorphic',.5,2,.1]] as const).map(([label,k,min,max,step])=><label key={k} className="inline-setting">{label}<input type="number" min={min} max={max} step={step} value={v[k]} disabled={p.locked} onChange={e=>patch({[k]:+e.target.value})}/></label>)}
 <label className="inline-setting">Lens key easing<select disabled={p.locked} value={v.easing} onChange={e=>patch({easing:e.target.value as CameraLens['easing']})}><option value="linear">Linear</option><option value="smooth">Smooth</option><option value="hold">Hold</option></select></label>
 <button className="wide-btn" disabled={p.locked||!inside} onClick={()=>edit({},true)}>Key lens / focus</button>
 {v.keys.map(k=><div key={k.frame} className="key-row"><button onClick={()=>p.onSeek(k.frame)}>Lens · {k.frame}f</button><button disabled={p.locked} onClick={()=>patch({...(!v.keys.filter(q=>q.frame!==k.frame).length?s:{}),keys:v.keys.filter(q=>q.frame!==k.frame)})}>Delete</button></div>)}
 <div className="inspect-head">CAMERA RIG</div>
 {(['aimTarget','focusTarget'] as const).map(k=><label key={k} className="inline-setting">{k==='aimTarget'?'Aim at layer':'Focus on layer'}<select disabled={p.locked} value={v[k]} onChange={e=>patch({[k]:e.target.value})}><option value="">Manual</option>{p.targets.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label>)}
 <label className="inline-setting">Camera shake<select disabled={p.locked} value={v.shake} onChange={e=>patch({shake:e.target.value as CameraLens['shake']})}><option value="none">Off</option><option value="handheld">Handheld</option><option value="drift">Slow drift</option></select></label>
 {v.shake!=='none'&&<>{(['shakeAmount','shakeFrequency','seed'] as const).map(k=><label key={k} className="inline-setting">{k==='shakeAmount'?'Amplitude':k==='shakeFrequency'?'Frequency (Hz)':'Seed'}<input type="number" step={k==='shakeFrequency'?.1:1} value={v[k]} disabled={p.locked} onChange={e=>patch({[k]:+e.target.value})}/></label>)}</>}
 <button className="wide-btn" disabled={p.locked} onClick={()=>p.onChange(undefined)}>Remove physical lens</button>
 <p className="inspect-hint">Rack focus uses two or more lens keys. Focus targeting overrides manual distance. Blur uses artistic scene-depth scaling, not a calibrated physical sensor simulation.</p>
 </div>
}
