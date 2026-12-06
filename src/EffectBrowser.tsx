import React,{useMemo,useState} from 'react';
import {Search,Star,Plus,X} from 'lucide-react';
import type {EffectDefinition} from './effects';
type Props={
 effects:EffectDefinition[];categories:string[];query:string;category:string;
 selected?:{name:string;kind:string;locked:boolean;count:number};
 favorites:string[];recent:string[];
 onQuery:(v:string)=>void;onCategory:(v:string)=>void;onFavorite:(id:string)=>void;
 onApply:(id:string)=>void;onPreview:(def:EffectDefinition)=>void;onStack:()=>void;
};
import {filterEffects} from './effectSearch';
import './fxWorkflow.css';
export function EffectBrowser(p:Props){
 const [compatible,setCompatible]=useState(true),[sort,setSort]=useState<'library'|'name'>('library'),[page,setPage]=useState({key:'',limit:24});
 const filterKey=JSON.stringify([p.query,p.category,p.selected?.kind,compatible,sort,p.category==='Recent'?p.recent:p.category==='Favorites'?p.favorites:[]]);
 const limit=page.key===filterKey?page.limit:24;
 const rows=useMemo(()=>filterEffects(p.effects,p.query,p.category,p.favorites,p.recent,p.selected?.kind,compatible,sort),[p.effects,p.query,p.category,p.favorites,p.recent,p.selected?.kind,compatible,sort]);
 return <div className="effect-browser effect-library">
  <div className="effect-library-top">
   <div className="effect-target"><span>{p.selected?<><strong>{p.selected.name}</strong><small>{p.selected.locked?'Locked layer':p.selected.count+' / 16 stack slots'}</small></>:<><strong>No layer selected</strong><small>Select a layer to apply effects</small></>}</span>{p.selected&&<button onClick={p.onStack}>View stack</button>}</div>
   <div className="search effect-search"><Search size={17}/><input aria-label="Search effects" placeholder="Search effects" value={p.query} onChange={e=>p.onQuery(e.target.value)}/>{p.query&&<button aria-label="Clear effect search" onClick={()=>p.onQuery('')}><X size={16}/></button>}</div>
   <div className="effect-filters" aria-label="Effect collections">{['All','Recent','Favorites'].map(v=><button key={v} aria-pressed={p.category===v} onClick={()=>p.onCategory(v)}>{v}</button>)}</div>
   <label className="effect-category-label">Category<select aria-label="Effect category" className="effect-category" value={['All','Recent','Favorites'].includes(p.category)?'All':p.category} onChange={e=>p.onCategory(e.target.value)}><option>All</option>{p.categories.map(c=><option key={c}>{c}</option>)}</select></label>
   {p.selected&&<label className="effect-compatible"><input type="checkbox" checked={compatible} onChange={e=>setCompatible(e.target.checked)}/>Compatible with this layer</label>}
   <div className="fx-result-toolbar"><div className="effect-result-count" role="status">{rows.length} {rows.length===1?'effect':'effects'}</div><label>Sort <select aria-label="Sort effects" value={sort} onChange={e=>setSort(e.target.value==='name'?'name':'library')}><option value="library">Library</option><option value="name">A–Z</option></select></label></div>
  </div>
  <div className="effect-results">
   {rows.slice(0,limit).map(f=>{
    const disabled=!p.selected||p.selected.locked||p.selected.count>=16||!f.kinds.includes(p.selected.kind);
    return <div key={f.id} className="effect-row effect-library-row"><button className="effect-apply" aria-label={'Apply '+f.name} disabled={disabled} onClick={()=>p.onApply(f.id)}><span><strong>{f.name}</strong><small>{f.category} · {f.description}</small></span><Plus size={16}/></button><button className="demo-open" aria-label={'Preview '+f.name} onClick={()=>p.onPreview(f)}>Preview</button><button className="effect-favorite" aria-label={'Favorite '+f.name} aria-pressed={p.favorites.includes(f.id)} onClick={()=>p.onFavorite(f.id)}><Star size={17} fill={p.favorites.includes(f.id)?'currentColor':'none'}/></button></div>
   })}
   {rows.length>limit&&<button className="fx-show-more" onClick={()=>setPage({key:filterKey,limit:limit+24})}>Show more effects ({Math.min(limit,rows.length)} of {rows.length})</button>}
   {!rows.length&&<div className="effect-empty"><strong>No matching effects</strong><small>Change the search or filters.</small><button onClick={()=>{p.onQuery('');p.onCategory('All');setCompatible(false)}}>Reset filters</button></div>}
  </div>
 </div>;
}
