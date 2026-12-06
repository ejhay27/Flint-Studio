import Dialog from './libraryDialog';
import React,{useEffect,useState} from 'react';
import {AlertTriangle,FolderOpen} from 'lucide-react';
import type {Project,Layer} from './workspace';
import {allLayers} from './projectLibrary';
import {loadAsset} from './audio';
import {loadMedia} from './projectPackage';

export default function MediaRecovery({project,onReplace}:{project:Project;onReplace:(layer:Layer,file:File)=>Promise<void>}) {
  const [missing,setMissing]=useState<Layer[]>([]),[open,setOpen]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState('');
  const sources=JSON.stringify(allLayers(project.layers).filter(l=>['image','video','audio'].includes(l.kind)).map(l=>[l.id,l.src,l.assetId,l.mediaId]));
  useEffect(()=>{
    let alive=true;
    const candidates=allLayers(project.layers).filter(l=>['image','video','audio'].includes(l.kind));
    // Blob URLs expire across browser sessions. Do not mislabel remote URLs as missing merely because of CORS.
    Promise.all(candidates.map(async l=>{
      if(l.src&&!l.src.startsWith('blob:'))return null;
      if(l.src){try{const r=await fetch(l.src);if(r.ok)return null}catch{}}
      if(l.mediaId){try{if(await loadMedia(l.mediaId))return null}catch{}}
      if(l.kind==='audio'&&l.assetId){try{if(await loadAsset(l.assetId))return null}catch{}}
      return l;
    })).then(items=>{if(alive)setMissing(items.filter((l):l is Layer=>!!l))});
    return()=>{alive=false};
  },[sources]);
  if(!missing.length)return null;
  return <>
    <button className="missing-media-trigger" onClick={()=>setOpen(true)}><AlertTriangle size={15}/>{missing.length} missing media</button>
    {open&&<Dialog title="Missing media" onClose={()=>setOpen(false)}>
      <p>These sources are unavailable. Choose the original files to restore them. Timing, effects and keyframes are kept.</p>
      <p className="library-muted">.flint documents reference media. Use a portable .flintpack to transfer the original media with your project.</p>
      {error&&<p role="alert">{error}</p>}
      <ul className="recovery-list">{missing.map(l=><li key={l.id}><span>{l.fileName||l.name}<small>{l.kind}</small></span><label className="library-file-button"><FolderOpen size={16}/>{busy===l.id?'Relinking…':'Relink'}<input aria-label={`Relink ${l.fileName||l.name}`} disabled={!!busy} type="file" accept={`${l.kind}/*`} onChange={async e=>{
        const f=e.target.files?.[0];e.target.value='';if(!f)return;
        setBusy(l.id);setError('');
        try{await onReplace(l,f)}catch(e){setError(String(e instanceof Error?e.message:e))}finally{setBusy('')}
      }}/></label></li>)}</ul>
    </Dialog>}
  </>;
}
