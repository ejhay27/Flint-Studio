import React,{useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
type HeaderProps={className?:string;children?:React.ReactNode};
/** Keep all original property controls mounted while collapsed, so temporary
 * input drafts and edit state survive accordion navigation. */
export function InspectorSection({title,defaultOpen=true,children}:{title:string;defaultOpen?:boolean;children:React.ReactNode}){
 const [open,setOpen]=useState(defaultOpen),id=useId(),section=useRef<HTMLElement>(null);
 useEffect(()=>{
  const el=section.current;if(!el)return;
  const expand=()=>setOpen(true),collapse=()=>setOpen(false);
  el.addEventListener('flint:expand-section',expand);el.addEventListener('flint:collapse-section',collapse);
  return()=>{el.removeEventListener('flint:expand-section',expand);el.removeEventListener('flint:collapse-section',collapse)};
 },[]);
 const nodes=React.Children.toArray(children);
 const index=nodes.findIndex(n=>React.isValidElement<HeaderProps>(n)&&n.props.className?.split(' ').includes('inspect-head'));
 const head=index>=0?nodes[index] as React.ReactElement<HeaderProps>:undefined;
 const extras=React.Children.toArray(head?.props.children).filter(n=>typeof n!=='string'||n.trim()!==title);
 const body=nodes.filter((_,i)=>i!==index);
 return <section ref={section} className="inspect-section inspector-accordion" data-inspector-section={title} data-expanded={open}>
  <div className="inspect-head accordion-head"><button className="accordion-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>{open?<ChevronDown size={15}/>:<ChevronRight size={15}/>}<span>{title}</span></button>{open&&extras.length>0&&<div className="accordion-actions">{extras}</div>}</div>
  <div className="accordion-content" id={id} hidden={!open}>{body}</div>
 </section>;
}
export function jumpInspector(heading:string){
 const panel=document.getElementById('inspector-panel');if(!panel)return;
 const section=Array.from(panel.querySelectorAll<HTMLElement>('[data-inspector-section]')).find(n=>n.dataset.inspectorSection===heading);
 const target=section||Array.from(panel.querySelectorAll<HTMLElement>('.inspect-head')).find(n=>n.textContent?.trim().startsWith(heading));
 if(!target)return;
 (section||target.closest('[data-inspector-section]'))?.dispatchEvent(new Event('flint:expand-section'));
 requestAnimationFrame(()=>{if(target.isConnected)target.scrollIntoView({block:'start',behavior:'instant' as ScrollBehavior})});
}
export function InspectorIndex({sections,onJump}:{sections:string[];onJump:(section:string)=>void}){
 return <div className="inspector-index">
  <select aria-label="Jump to inspector section" value="" onChange={e=>{if(e.target.value)onJump(e.target.value)}}><option value="">Jump to property…</option>{sections.map(s=><option key={s} value={s}>{s.charAt(0)+s.slice(1).toLowerCase()}</option>)}</select>
  <button aria-label="Collapse all inspector sections" onClick={()=>document.querySelectorAll('#inspector-panel [data-inspector-section]').forEach(el=>el.dispatchEvent(new Event('flint:collapse-section')))}>Collapse</button>
  <button aria-label="Expand all inspector sections" onClick={()=>document.querySelectorAll('#inspector-panel [data-inspector-section]').forEach(el=>el.dispatchEvent(new Event('flint:expand-section')))}>Expand</button>
 </div>;
}
