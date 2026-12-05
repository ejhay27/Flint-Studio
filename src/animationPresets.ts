export const PRESET_NAMES=['fade','slide-left','slide-right','slide-up','slide-down','scale','pop','spin','float','pulse','sway','orbit'] as const;
export type PresetName=typeof PRESET_NAMES[number];
export type PresetSlot='entrance'|'exit'|'loop';
export type AnimationPreset={name:PresetName;duration:number;strength:number;easing:'Linear'|'Ease in'|'Ease out'|'Ease in out';enabled:boolean};
export type AnimationPresets=Partial<Record<PresetSlot,AnimationPreset>>;
export const PRESET_SLOTS:PresetSlot[]=['entrance','exit','loop'];
export const PRESET_LABELS:Record<PresetName,string>={fade:'Fade', 'slide-left':'Slide left','slide-right':'Slide right','slide-up':'Slide up','slide-down':'Slide down',scale:'Scale',pop:'Pop',spin:'Spin',float:'Float',pulse:'Pulse',sway:'Sway',orbit:'Orbit'};
export const presetsFor=(slot:PresetSlot):readonly PresetName[]=>slot==='loop'?['float','pulse','sway','orbit','spin']:['fade','slide-left','slide-right','slide-up','slide-down','scale','pop','spin'];
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
export function defaultPreset(name:PresetName):AnimationPreset{return {name,duration:1,strength:100,easing:'Ease in out',enabled:true}}
export function normalizePreset(v:unknown,slot:PresetSlot):AnimationPreset|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<AnimationPreset>;
 if(!p.name||!presetsFor(slot).includes(p.name))return undefined;
 return {name:p.name,duration:clamp(finite(p.duration,1),.05,120),strength:clamp(finite(p.strength,100),0,300),easing:p.easing==='Linear'||p.easing==='Ease in'||p.easing==='Ease out'?p.easing:'Ease in out',enabled:p.enabled!==false};
}
export function normalizePresets(v:unknown):AnimationPresets|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as AnimationPresets,out:AnimationPresets={};
 for(const slot of PRESET_SLOTS){const a=normalizePreset(p[slot],slot);if(a)out[slot]=a}return out;
}
export const hasPresets=(p?:AnimationPresets)=>!!p&&PRESET_SLOTS.some(s=>p[s]?.enabled);
type Pose={x:number;y:number;scale:number;rotation:number;opacity:number};
const ease=(t:number,m:AnimationPreset['easing'])=>m==='Ease in'?t*t:m==='Ease out'?1-(1-t)**2:m==='Ease in out'?t<.5?2*t*t:1-(-2*t+2)**2/2:t;
export function applyPresets<T extends Pose>(base:T,presets:AnimationPresets|undefined,frame:number,start:number,duration:number,fps:number):T{
 if(!hasPresets(presets))return base;
 const rate=Math.max(1,fps),time=clamp(frame-start,0,Math.max(0,duration-1))/rate,span=Math.max(0,duration-1)/rate;
 const out={...base};
 const enter=presets?.entrance,exit=presets?.exit;
 // When an entrance and exit overlap, proportionally compress the two windows.
 const a=enter?.enabled?enter.duration:0,b=exit?.enabled?exit.duration:0,fit=a+b>span&&a+b>0?span/(a+b):1;
 for(const slot of PRESET_SLOTS){
  const p=presets?.[slot];if(!p?.enabled)continue;const s=p.strength/100;
  if(slot==='loop'){
   const t=time/Math.max(.05,p.duration),theta=t*2*Math.PI;
   if(p.name==='float')out.y+=Math.sin(theta)*35*s;
   else if(p.name==='pulse')out.scale*=Math.max(.001,1+Math.sin(theta)*.12*s);
   else if(p.name==='sway')out.rotation+=Math.sin(theta)*15*s;
   else if(p.name==='orbit'){out.x+=(Math.cos(theta)-1)*50*s;out.y+=Math.sin(theta)*50*s}
   else if(p.name==='spin')out.rotation+=360*t*s;
   continue;
  }
  if(span<=0)continue;
  const length=Math.max(.00001,p.duration*fit),raw=slot==='entrance'?clamp(time/length,0,1):clamp((span-time)/length,0,1),t=ease(raw,p.easing),q=1-t;
  switch(p.name){
   case 'fade':out.opacity*=1-clamp(q*s,0,1);break;
   case 'slide-left':out.x-=q*160*s;break;
   case 'slide-right':out.x+=q*160*s;break;
   case 'slide-up':out.y-=q*160*s;break;
   case 'slide-down':out.y+=q*160*s;break;
   case 'scale':out.scale*=Math.max(.001,1-q*.8*s);break;
   case 'pop':out.scale*=Math.max(.001,1-q*.7*s+Math.sin(Math.PI*t)*.22*s);break;
   case 'spin':out.rotation+=q*180*s;out.opacity*=1-clamp(q*s,0,1);break;
  }
 }
 out.opacity=clamp(out.opacity,0,1);out.scale=clamp(out.scale,.001,100);return out;
}
export type SavedPreset={label:string;slot:PresetSlot;preset:AnimationPreset};
export const normalizeSavedPresets=(v:unknown):SavedPreset[]=>Array.isArray(v)?v.slice(0,40).flatMap(x=>{if(!x||typeof x.label!=='string'||!x.label.trim()||!PRESET_SLOTS.includes(x.slot))return [];const preset=normalizePreset(x.preset,x.slot);return preset?[{label:x.label.trim().slice(0,60),slot:x.slot,preset}]:[]}):[];
