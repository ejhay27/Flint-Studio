import React,{useMemo,useState} from 'react';
import {Search,Star,Plus,X} from 'lucide-react';
import type {EffectDefinition} from './effects';
type Props={
 effects:EffectDefinition[];categories:string[];query:string;category:string;
 selected?:{name:string;kind:string;locked:boolean;count:number};
 favorites:string[];recent:string[];
 onQuery:(v:string)=>void;onCategory:(v:string)=>void;onFavorite:(id:string)=>void;
 onApply:(id:string)=>void;onStack:()=>void;
};
export function filterEffects(effects:EffectDefinition[],query:string,category:string,favorites:string[],recent:string[],kind?:string,compatibleOnly=false){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const rows=effects.filter(f=>{
  if(category==='Favorites'&&!favorites.includes(f.id)||category==='Recent'&&!recent.includes(f.id)||!['All','Favorites','Recent'].includes(category)&&f.category!==category)return false;
  if(compatibleOnly&&kind&&!f.kinds.includes(kind))return false;
  const hay=[f.name,f.category,f.description,...f.params.map(p=>p.label)].join(' ').toLowerCase();
  return terms.every(t=>hay.includes(t));
 });
 return category==='Recent'?rows.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id)):rows;
}
export function EffectBrowser(p:Props){
 const [compatible,setCompatible]=useState(true);
 const rows=useMemo(()=>filterEffects(p.effects,p.query,p.category,p.favorites,p.recent,p.selected?.kind,compatible),[p.effects,p.query,p.category,p.favorites,p.recent,p.selected?.kind,compatible]);
 return <div className="effect-browser effect-library">
  <div className="effect-library-top">
   <div className="effect-target"><span>{p.selected?<><strong>{p.selected.name}</strong><small>{p.selected.locked?'Locked layer':p.selected.count+' applied effects'}</small></>:<><strong>No layer selected</strong><small>Select a layer to apply effects</small></>}</span>{p.selected&&<button onClick={p.onStack}>View stack</button>}</div>
   <div className="search effect-search"><Search size={17}/><input aria-label="Search effects" placeholder="Search effects" value={p.query} onChange={e=>p.onQuery(e.target.value)}/>{p.query&&<button aria-label="Clear effect search" onClick={()=>p.onQuery('')}><X size={16}/></button>}</div>
   <div className="effect-filters" aria-label="Effect collections">{['All','Recent','Favorites'].map(v=><button key={v} aria-pressed={p.category===v} onClick={()=>p.onCategory(v)}>{v}</button>)}</div>
   <label className="effect-category-label">Category<select aria-label="Effect category" className="effect-category" value={['All','Recent','Favorites'].includes(p.category)?'All':p.category} onChange={e=>p.onCategory(e.target.value)}><option>All</option>{p.categories.map(c=><option key={c}>{c}</option>)}</select></label>
   {p.selected&&<label className="effect-compatible"><input type="checkbox" checked={compatible} onChange={e=>setCompatible(e.target.checked)}/>Compatible with this layer</label>}
   <div className="effect-result-count" role="status">{rows.length} {rows.length===1?'effect':'effects'}</div>
  </div>
  <div className="effect-results">
   {rows.map(f=>{
    const disabled=!p.selected||p.selected.locked||!f.kinds.includes(p.selected.kind);
    return <div key={f.id} className="effect-row effect-library-row"><button className="effect-apply" aria-label={'Apply '+f.name} disabled={disabled} onClick={()=>p.onApply(f.id)}><span><strong>{f.name}</strong><small>{f.category} · {f.description}</small></span><Plus size={16}/></button><button className="effect-favorite" aria-label={'Favorite '+f.name} aria-pressed={p.favorites.includes(f.id)} onClick={()=>p.onFavorite(f.id)}><Star size={17} fill={p.favorites.includes(f.id)?'currentColor':'none'}/></button></div>
   })}
   {!rows.length&&<div className="effect-empty"><strong>No matching effects</strong><small>Change the search or filters.</small><button onClick={()=>{p.onQuery('');p.onCategory('All');setCompatible(false)}}>Reset filters</button></div>}
  </div>
 </div>;
}
