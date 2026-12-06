import {inspectorGroups,inspectorLabel} from './inspectorNavigation';
import './inspectorRefinement.css';
import React,{useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,ChevronRight,Search,X} from 'lucide-react';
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
 const [query,setQuery]=useState(''),[actual,setActual]=useState<string[]>([]);const root=useRef<HTMLDivElement>(null);
 // Read the mounted accordions, so conditional/new sections cannot disappear from navigation.
 useEffect(()=>{const panel=root.current?.closest('#inspector-panel');if(!panel)return;const sync=()=>{const names=Array.from(panel.querySelectorAll<HTMLElement>('[data-inspector-section]')).map(n=>n.dataset.inspectorSection!).filter(Boolean);setActual(old=>old.join('|')===names.join('|')?old:names)};sync();const observer=new MutationObserver(sync);observer.observe(panel,{childList:true,subtree:true});return()=>observer.disconnect()},[]);
 const groups=inspectorGroups(actual.length?actual:sections,query),found=groups.flatMap(g=>g.sections);
 const jump=(name:string)=>{onJump(name);setQuery('')};
 return <div className="inspector-index inspector-navigation" ref={root}>
  <div className="inspector-search"><Search size={14} aria-hidden="true"/><input aria-label="Find inspector property" placeholder="Find a property" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&found.length){e.preventDefault();jump(found[0])}if(e.key==='Escape'){e.stopPropagation();setQuery('')}}}/>{query&&<button aria-label="Clear inspector search" onClick={()=>setQuery('')}><X size={14}/></button>}</div>
  {query.trim()?<div className="inspector-search-results" aria-label="Matching inspector sections">{groups.map(g=><div key={g.name}><small>{g.name}</small>{g.sections.map(name=><button key={name} onClick={()=>jump(name)}>{inspectorLabel(name)}<ChevronRight size={13}/></button>)}</div>)}{!found.length&&<p role="status">No matching sections</p>}</div>:null}
  <div className="inspector-navigation-row"><select aria-label="Jump to inspector section" value="" onChange={e=>{if(e.target.value)jump(e.target.value)}}><option value="">Browse properties</option>{inspectorGroups(actual.length?actual:sections).map(g=><optgroup label={g.name} key={g.name}>{g.sections.map(name=><option key={name} value={name}>{inspectorLabel(name)}</option>)}</optgroup>)}</select>
  <button aria-label="Collapse all inspector sections" onClick={()=>document.querySelectorAll('#inspector-panel [data-inspector-section]').forEach(el=>el.dispatchEvent(new Event('flint:collapse-section')))}>Collapse</button>
  <button aria-label="Expand all inspector sections" onClick={()=>document.querySelectorAll('#inspector-panel [data-inspector-section]').forEach(el=>el.dispatchEvent(new Event('flint:expand-section')))}>Expand</button></div>
 </div>;
}
