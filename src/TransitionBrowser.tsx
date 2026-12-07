import React,{useMemo,useState} from 'react';
import {Search,X,ArrowRight,Plus} from 'lucide-react';
import type {TransitionDef} from './transitions';
import {searchTransitions} from './browserUX';
export function TransitionBrowser({items,available,onChoose,onPreview}:{items:TransitionDef[];available:number;onChoose:(id:string)=>void;onPreview:(id:string)=>void}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState('All');
 const categories=useMemo(()=>['All',...new Set(items.map(t=>t.category))],[items]);
 const rows=useMemo(()=>searchTransitions(items,query,category),[items,query,category]);
 return <div className="transition-library transition-browser">
  <div className="media-browser-tools">
   <div className="search"><Search size={16}/><input aria-label="Search transitions" placeholder="Search transitions" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear transition search" onClick={()=>setQuery('')}><X size={16}/></button>}</div>
   <label className="transition-filter">Category<select aria-label="Transition category" value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
   <div className="transition-readiness"><ArrowRight size={16}/><span>{available<2?'Add two visual layers to create a transition.':'Choose a transition, then select overlapping clips.'}</span></div>
   <span className="media-count" role="status">{rows.length} transitions</span>
  </div>
  <div className="transition-results">{rows.map(t=><div key={t.id} className="transition-preview-row"><button className="effect-row transition-result" aria-label={'Configure '+t.name} disabled={available<2} onClick={()=>onChoose(t.id)}><span><strong>{t.name}</strong><small>{t.category} · {t.description}</small></span><Plus size={16}/></button><button className="demo-open" aria-label={'Preview '+t.name} onClick={()=>onPreview(t.id)}>Preview</button></div>)}
   {!rows.length&&<div className="media-empty">No matching transitions <button onClick={()=>{setQuery('');setCategory('All')}}>Clear filters</button></div>}
  </div>
 </div>
}
