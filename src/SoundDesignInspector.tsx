import React,{useState} from 'react';
import {normalizeRack,type AudioRack} from './audioProduction';
type Props={rack:AudioRack;locked:boolean;onChange:(patch:Partial<AudioRack>)=>void};
type NumberKey={ [K in keyof AudioRack]-?:NonNullable<AudioRack[K]> extends number?K:never }[keyof AudioRack];
const sections=[
 {name:'Noise gate',summary:'Attenuate quiet passages using a smoothed stereo envelope.',toggle:'gate',controls:[['Threshold','gateThreshold',-75,-15,1,' dB'],['Attenuation','gateRange',0,60,1,' dB'],['Response','gateResponse',5,100,1,' ms']]},
 {name:'Saturation',summary:'Blend soft-clipped harmonics into the dry signal.',mix:'driveMix',controls:[['Mix','driveMix',0,1,.01,'%'],['Drive','driveDb',0,24,.5,' dB']]},
 {name:'Chorus',summary:'Blend a short, periodically modulated delay with the original.',mix:'chorusMix',controls:[['Mix','chorusMix',0,.6,.01,'%'],['Rate','chorusRate',.1,5,.1,' Hz'],['Depth','chorusDepth',.5,8,.1,' ms']]},
 {name:'Echo',summary:'Four finite repeats with adjustable decay between repeats.',mix:'delayMix',controls:[['Mix','delayMix',0,.7,.01,'%'],['Time','delayMs',40,500,1,' ms'],['Repeat decay','delayFeedback',0,.7,.01,'%']]},
 {name:'Reverb shaping',summary:'Control early spacing and high-frequency damping of the room effect.',mix:'reverb',controls:[['Mix','reverb',0,.7,.01,'%'],['Decay','decay',.2,1.5,.1,' s'],['Pre-delay','preDelay',0,120,1,' ms'],['Damping cutoff','damping',1000,18000,100,' Hz']]}
] as const;
export function SoundDesignInspector({rack,locked,onChange}:Props){
 const p=normalizeRack(rack)!;
 const [open,setOpen]=useState<string[]>([]);
 const off=locked||!p.enabled;
 return <div className="sound-design-inspector"><div className="inspect-head">SOUND DESIGN</div>
 <div className="action-grid">
 <button disabled={off} onClick={()=>onChange({gate:true,gateThreshold:-48,gateRange:30,gateResponse:20})}>Clean dialogue</button>
 <button disabled={off} onClick={()=>onChange({driveMix:.35,driveDb:9})}>Warm saturation</button>
 <button disabled={off} onClick={()=>onChange({chorusMix:.3,chorusRate:.7,chorusDepth:4})}>Soft chorus</button>
 <button disabled={off} onClick={()=>onChange({delayMix:.32,delayMs:250,delayFeedback:.45,reverb:.15,preDelay:30,damping:6000})}>Ambient echo</button>
 </div>
 {sections.map(s=>{
  const expanded=open.includes(s.name),enabled='toggle'in s?!!p.gate:!!p[s.mix];
  return <div className="sound-design-section" key={s.name}>
   <button className="sound-design-heading" aria-expanded={expanded} onClick={()=>setOpen(old=>expanded?old.filter(x=>x!==s.name):[...old,s.name])}><strong>{s.name}</strong><span>{enabled?'On':'Off'} {expanded?'▴':'▾'}</span></button>
   {expanded&&<div className="sound-design-controls"><small>{s.summary}</small>
   {'toggle'in s&&<label className="inline-setting">Enable gate<input type="checkbox" checked={!!p.gate} disabled={off} onChange={e=>onChange({gate:e.target.checked})}/></label>}
   {s.controls.map(([label,key,min,max,step,suffix])=>{const value=p[key as NumberKey] as number;return <label key={key} className="audio-slider"><span>{label}<b>{suffix==='%'?Math.round(value*100)+'%':Number(value.toFixed(2))+suffix}</b></span><input aria-label={s.name+' '+label} type="range" disabled={off} min={min} max={max} step={step} value={value} onChange={e=>onChange({[key]:+e.target.value})}/></label>})}
   {'mix'in s&&<button disabled={off||!enabled} onClick={()=>onChange({[s.mix]:0})}>Bypass {s.name.toLowerCase()}</button>}
   </div>}
  </div>
 })}
 <button className="wide-btn" disabled={off} onClick={()=>onChange({gate:false,driveMix:0,chorusMix:0,delayMix:0,reverb:0})}>Bypass sound design</button>
 <small>Processing order: gate, EQ, compressor, saturation, trim, chorus, echo, reverb. Presets modify only their named settings.</small>
 </div>
}
