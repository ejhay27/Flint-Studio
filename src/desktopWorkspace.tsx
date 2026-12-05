import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties} from 'react';
import type {WorkspaceLayout} from './workspaceShell';

export type Preset = 'Essentials'|'Studio'|'Motion';
type Sizes = {browser:number;inspector:number;timeline:number;shelf:number};
const defaults:Record<Preset,Sizes> = {
  Essentials:{browser:240,inspector:288,timeline:232,shelf:210},
  Studio:{browser:264,inspector:304,timeline:280,shelf:250},
  Motion:{browser:240,inspector:352,timeline:320,shelf:300},
};
const key='flint-workspace-arrangement-v1';
function stored():{preset:Preset;sizes:Partial<Record<string,Sizes>>} {
  try {
    const v=JSON.parse(localStorage.getItem(key)||'null');
    if(v&&Object.prototype.hasOwnProperty.call(defaults,v.preset))return {preset:v.preset,sizes:v.sizes&&typeof v.sizes==='object'?v.sizes:{}};
  }catch{/* Private browsing/corrupt preferences must not block editing. */}
  return {preset:'Studio',sizes:{}};
}
const clamp=(n:number,min:number,max:number)=>Math.round(Math.max(min,Math.min(max,n)));

/** Preferences are workspace-only: never part of v1 documents or edit history. */
export function useWorkspaceArrangement(layout:WorkspaceLayout,left:(v:boolean)=>void,right:(v:boolean)=>void) {
  const [settings,setSettings]=useState(stored);
  const [viewport,setViewport]=useState({width:innerWidth,height:innerHeight});
  const portrait=layout==='tablet'&&viewport.width<900&&viewport.height>viewport.width;
  const bucket=layout==='phone'?'phone':portrait?'portrait':layout;
  const initial=defaults[settings.preset];
  const raw=settings.sizes[`${settings.preset}-${bucket}`]||initial;
  const bound=(name:keyof Sizes,value:number)=>{
    const shelf=Number.isFinite(raw.shelf)?raw.shelf:initial.shelf;
    const timeline=Number.isFinite(raw.timeline)?raw.timeline:initial.timeline;
    const max=name==='timeline'?Math.max(210,portrait?viewport.height-350-clamp(shelf,160,Math.max(160,viewport.height-560)):viewport.height-360):
      name==='shelf'?Math.max(160,viewport.height-350-clamp(timeline,210,Math.max(210,viewport.height-510))):
      Math.max(220,Math.min(420,viewport.width*(layout==='desktop'?.3:.42)));
    return clamp(value,name==='timeline'?210:name==='shelf'?160:220,max);
  };
  const sizes=Object.fromEntries((Object.keys(initial) as (keyof Sizes)[]).map(n=>[n,bound(n,Number.isFinite(raw[n])?raw[n]:initial[n])])) as Sizes;
  useEffect(()=>{
    const resize=()=>setViewport({width:innerWidth,height:innerHeight});
    addEventListener('resize',resize);return()=>removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify(settings))}catch{/* Storage may be disabled. */}
  },[settings]);
  useLayoutEffect(()=>{
    if(layout==='phone')return;
    // Apply panel visibility before the preset is painted or a following shortcut runs.
    // Presets change arrangement, never documents, selection or feature availability.
    if(settings.preset==='Motion'){left(false);right(true)}
    else {right(layout==='desktop'&&settings.preset==='Studio');left(true)}
  },[settings.preset,layout]); // Shell setters intentionally reflect the current layout.
  const resize=(name:keyof Sizes,value:number)=>setSettings(s=>({...s,sizes:{
    ...s.sizes,[`${s.preset}-${bucket}`]:{...sizes,[name]:bound(name,value)},
  }}));
  const style={
    '--browser-width':`${sizes.browser}px`,'--inspector-width':`${sizes.inspector}px`,
    '--timeline-height':`${sizes.timeline}px`,'--shelf-height':`${sizes.shelf}px`,
  } as CSSProperties;
  return {preset:settings.preset,setPreset:(preset:Preset)=>setSettings(s=>({...s,preset})),
    reset:()=>setSettings(s=>({...s,sizes:{...s.sizes,[`${s.preset}-${bucket}`]:defaults[s.preset]}})),
    portrait,sizes,resize,style,bound};
}

/** Pointer capture confines touch/mouse/pen resizing to this divider.
 * Escape/pointercancel roll back. Keyboard arrows adjust, Shift makes coarse steps. */
export function WorkspaceDivider({name,axis,value,min,max,onChange,reverse=false,controls}:{
  name:string;axis:'x'|'y';value:number;min:number;max:number;
  onChange:(value:number)=>void;reverse?:boolean;controls:string;
}) {
  const drag=useRef<{id:number;start:number;value:number}|null>(null);
  const change=useRef(onChange);change.current=onChange;
  useEffect(()=>{
    const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'&&drag.current){change.current(drag.current.value);drag.current=null}};
    addEventListener('keydown',cancel);return()=>removeEventListener('keydown',cancel);
  },[]);
  return <div className={`workspace-divider divider-${axis}`} role="separator" tabIndex={0}
    aria-label={name} aria-orientation={axis==='x'?'vertical':'horizontal'}
    aria-controls={controls} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
    aria-valuetext={`${value} pixels`} title={`${name} · drag or use arrow keys · Escape cancels`}
    onKeyDown={e=>{
      let next=value;const step=e.shiftKey?32:8;
      if(e.key==='Home')next=min;
      else if(e.key==='End')next=max;
      else if(e.key===(axis==='x'?'ArrowLeft':'ArrowUp'))next+=step*(reverse?1:-1);
      else if(e.key===(axis==='x'?'ArrowRight':'ArrowDown'))next+=step*(reverse?-1:1);
      else return;
      e.preventDefault();onChange(clamp(next,min,max));
    }}
    onPointerDown={e=>{
      if(e.button!==0)return;e.preventDefault();e.currentTarget.focus();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,start:axis==='x'?e.clientX:e.clientY,value};
    }}
    onPointerMove={e=>{
      const d=drag.current;if(!d||d.id!==e.pointerId)return;
      onChange(clamp(d.value+((axis==='x'?e.clientX:e.clientY)-d.start)*(reverse?-1:1),min,max));
    }}
    onPointerUp={()=>{drag.current=null}}
    onPointerCancel={()=>{if(drag.current)onChange(drag.current.value);drag.current=null}}
    onLostPointerCapture={()=>{if(drag.current)onChange(drag.current.value);drag.current=null}}
  />;
}
