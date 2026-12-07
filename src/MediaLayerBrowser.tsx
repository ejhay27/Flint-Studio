import {groupRows} from './groupHierarchy';
import React,{useState,useMemo} from 'react';
import {Search,X,Video,Image,Music,Type,Shapes,Layers,Camera,Eye,EyeOff,Lock,Unlock,ArrowUp,ArrowDown,ChevronRight,ChevronDown} from 'lucide-react';
import type {Layer} from './workspace';
import {findLayers} from './browserUX';
const icon=(kind:string)=>kind==='video'?Video:kind==='image'?Image:kind==='audio'?Music:kind==='text'?Type:kind==='shape'?Shapes:kind==='camera'?Camera:Layers;
type Props={collapsed:ReadonlySet<string>;onToggleGroup:(id:string)=>void;layers:Layer[];selected:string;fps:number;onSelect:(id:string)=>void;onInspect:(id:string)=>void;onRename:(id:string,name:string)=>void;onToggle:(id:string,key:'visible'|'locked')=>void;onMove:(id:string,direction:-1|1)=>void};
export function MediaLayerBrowser(p:Props){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('media');
 const [editing,setEditing]=useState<string|null>(null),[name,setName]=useState('');
 const hierarchy=useMemo(()=>groupRows(p.layers,filter==='all'&&!query.trim()?p.collapsed:new Set()),[p.layers,p.collapsed,filter,query]);
 const rows=useMemo(()=>{const found=new Set(findLayers(p.layers,query,filter).map(l=>l.id));return hierarchy.filter(r=>found.has(r.layer.id))},[hierarchy,p.layers,query,filter]);
 const selected=p.layers.find(l=>l.id===p.selected),index=p.layers.findIndex(l=>l.id===p.selected);
 const finish=()=>{if(editing&&name.trim())p.onRename(editing,name.trim().slice(0,160));setEditing(null)};
 return <div className="asset-list media-layer-browser">
  <div className="media-browser-tools">
   <div className="search"><Search size={16}/><input aria-label="Search project layers" placeholder="Search media or layers" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear layer search" onClick={()=>setQuery('')}><X size={16}/></button>}</div>
   <div className="media-filter" aria-label="Layer collections">{[['media','Media'],['all','All layers'],['image','Images'],['video','Videos'],['audio','Audio']].map(([v,label])=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{label}</button>)}</div>
   <span className="media-count" role="status">{rows.length} {rows.length===1?'layer':'layers'}</span>
   {selected&&<div className="selected-layer-actions">
    <span title={selected.name}>{selected.name}</span>
    <button onClick={()=>p.onInspect(selected.id)}>Layer properties</button>
    <button aria-label="Move selected layer up" disabled={selected.locked||index<=0||p.layers[index-1]?.locked} onClick={()=>p.onMove(selected.id,-1)}><ArrowUp size={16}/></button>
    <button aria-label="Move selected layer down" disabled={selected.locked||index>=p.layers.length-1||p.layers[index+1]?.locked} onClick={()=>p.onMove(selected.id,1)}><ArrowDown size={16}/></button>
   </div>}
  </div>
  <div className="media-layer-results">{rows.map(({layer:l,depth,childCount})=>{
   const Icon=icon(l.kind);
   return <div key={l.id} className="media-layer-row" data-selected={l.id===p.selected} data-kind={l.kind}>
    {filter==='all'&&!query.trim()&&<><span className="group-indent" aria-hidden="true" style={{width:Math.min(4,depth)*8}}/>{l.kind==='group'&&childCount>0&&<button className="group-disclosure" aria-label={(p.collapsed.has(l.id)?'Expand ':'Collapse ')+l.name} aria-expanded={!p.collapsed.has(l.id)} onClick={()=>p.onToggleGroup(l.id)}>{p.collapsed.has(l.id)?<ChevronRight size={16}/>:<ChevronDown size={16}/>}</button>}</>}
    {editing===l.id?<form className="media-rename" onSubmit={e=>{e.preventDefault();finish()}}><input aria-label="Layer name" maxLength={160} value={name} onChange={e=>setName(e.target.value)}/><button type="submit">Save</button><button type="button" onClick={()=>setEditing(null)}>Cancel</button></form>:<>
     <button className="media-layer-main" aria-pressed={l.id===p.selected} aria-label={'Select project layer '+l.name} onClick={()=>p.onSelect(l.id)}><span className="media-kind-icon"><Icon size={19}/></span><span><strong>{l.name}</strong><small>{l.kind} · {(l.duration/p.fps).toFixed(2)}s{['image','video','audio'].includes(l.kind)&&!l.src?' · Relink required':''}</small></span></button>
     <button aria-label={'Rename '+l.name} disabled={l.locked} onClick={()=>{setEditing(l.id);setName(l.name)}} className="media-rename-button">Rename</button>
    </>}
    <button aria-label={(l.visible?'Hide project layer ':'Show project layer ')+l.name} aria-pressed={l.visible} onClick={()=>p.onToggle(l.id,'visible')}>{l.visible?<Eye size={16}/>:<EyeOff size={16}/>}</button>
    <button aria-label={(l.locked?'Unlock project layer ':'Lock project layer ')+l.name} aria-pressed={l.locked} onClick={()=>p.onToggle(l.id,'locked')}>{l.locked?<Lock size={16}/>:<Unlock size={16}/>}</button>
   </div>;
  })}{!rows.length&&<div className="media-empty">{p.layers.length?'No matching layers':'Import media or add a layer to begin'}</div>}</div>
 </div>
}
