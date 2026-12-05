import Dialog from './libraryDialog';
import {readRecovery,writeRecovery,clearRecovery,type Recovery} from './recoveryJournal';
import {readProjectPackage} from './projectPackage';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Plus,FolderOpen,Search,Settings,Copy,Pencil,Trash2,Film,MoreHorizontal} from 'lucide-react';
import Editor,{makeProject,normalizeProject,type Project} from './workspace';
import {defaultSettings,listEntries,putEntry,deleteEntry,newEntry,migrateLegacy,getDefaults,putDefaults,hasSessionMedia,type Defaults,type LibraryEntry} from './projectLibrary';


type Capture=()=>string|undefined;
type Modal={kind:'new'|'settings'}|{kind:'rename'|'delete';entry:LibraryEntry};
const contentSignature=(p:Project)=>JSON.stringify(p,(k,v)=>k==='src'&&typeof v==='string'&&v.startsWith('blob:')?'browser-local-source':v);
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
function DimensionFields({value,onChange}:{value:Defaults;onChange:(v:Defaults)=>void}) {
  const presets=[{name:'Landscape',width:1920,height:1080},{name:'Portrait',width:1080,height:1920},{name:'Square',width:1080,height:1080}];
  return <><div className="library-presets" aria-label="Composition format">{presets.map(p=><button key={p.name} type="button" aria-pressed={value.width===p.width&&value.height===p.height} onClick={()=>onChange({...value,width:p.width,height:p.height})}>{p.name}</button>)}</div><div className="library-dimensions">
    <label>Width<input required type="number" min="16" max="16384" value={value.width} onChange={e=>onChange({...value,width:+e.target.value})}/></label>
    <label>Height<input required type="number" min="16" max="16384" value={value.height} onChange={e=>onChange({...value,height:+e.target.value})}/></label>
    <label>Frame rate<select aria-label="Frame rate" value={value.fps} onChange={e=>onChange({...value,fps:+e.target.value})}>{[24,25,30,50,60,120].map(n=><option key={n} value={n}>{n} fps</option>)}</select></label>
    <label>Duration (s)<input required type="number" min="1" max="86400" value={value.duration} onChange={e=>onChange({...value,duration:+e.target.value})}/></label>
  </div></>;
}
export default function Studio() {
  const [entries,setEntries]=useState<LibraryEntry[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[session,setSession]=useState<LibraryEntry|null>(null);
  const [recovery,setRecovery]=useState<Recovery|undefined>();
  const [message,setMessage]=useState(''),[status,setStatus]=useState('Saved locally'),[query,setQuery]=useState(''),[sort,setSort]=useState('modified'),[modal,setModal]=useState<Modal|null>(null);
  const [name,setName]=useState('Untitled project'),[defaults,setDefaults]=useState<Defaults>(defaultSettings),[dimensions,setDimensions]=useState<Defaults>(defaultSettings),[busy,setBusy]=useState(false);
  const importRef=useRef<HTMLInputElement>(null),draft=useRef<LibraryEntry|null>(null),timer=useRef<number|undefined>(undefined),capture=useRef<Capture>(()=>undefined);
  const journalTimer=useRef<number|undefined>(undefined),journalToken=useRef(''),dirty=useRef(false);
  const checkpoint=()=>{if(dirty.current&&draft.current&&journalToken.current)try{writeRecovery(localStorage,draft.current,journalToken.current)}catch{}};
  const previewRevision=useRef(-1);const serial=useRef(Promise.resolve()),revision=useRef(0),signature=useRef(''),content=useRef(''),initialized=useRef(false);
  const refresh=useCallback(async()=>setEntries(await listEntries()),[]);
  const start=useCallback((entry:LibraryEntry)=>{
    clearTimeout(timer.current);clearTimeout(journalTimer.current);dirty.current=false;journalToken.current='';draft.current=entry;signature.current=JSON.stringify(entry.document);content.current=contentSignature(entry.document);revision.current++;
    previewRevision.current=-1;setSession(entry);setStatus('Saved locally');setError('');setMessage('Project opened');
    // The legacy seed link remains supported, but Home is the normal launch route.
    history.replaceState(null,'',location.pathname);
  },[]);
  const initialize=useCallback(async()=>{
    setError('');setReady(false);
    try{
      await migrateLegacy(normalizeProject);setDefaults(await getDefaults());await refresh();setReady(true);
      try{const r=readRecovery(localStorage);if(r){const saved=(await listEntries()).find(e=>e.id===r.entry.id);if(!saved||r.entry.modifiedAt>=saved.modifiedAt&&JSON.stringify(saved.document,(k,v)=>k==='src'&&typeof v==='string'&&v.startsWith('blob:')?undefined:v)!==JSON.stringify(r.entry.document))setRecovery(r);else clearRecovery(localStorage,r.token)}}catch{}
      if(!initialized.current){
        initialized.current=true;
        const raw=new URLSearchParams(location.search).get('project');
        if(raw){
          const json=decodeURIComponent(Array.prototype.map.call(atob(raw),(c:string)=>'%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join(''));
          const entry=newEntry(normalizeProject(JSON.parse(json)));await putEntry(entry);start(entry);
        }
      }
    }catch(e){setError(`Local library unavailable: ${errorText(e)}`)}
  },[refresh,start]);
  useEffect(()=>{if(!message)return;const t=window.setTimeout(()=>setMessage(''),2200);return()=>clearTimeout(t)},[message]);
  useEffect(()=>{void initialize();return()=>{clearTimeout(timer.current);clearTimeout(journalTimer.current)}},[initialize]);
  const persist=useCallback(async()=>{
    clearTimeout(timer.current);
    if(!draft.current)return true;
    const rev=revision.current,entry={...draft.current},token=journalToken.current;
    clearTimeout(journalTimer.current);checkpoint();
    try{entry.thumbnail=capture.current()||entry.thumbnail}catch{}
    setStatus('Saving locally…');
    // Each write waits for the previous transaction; older snapshots cannot overwrite newer edits.
    const task=serial.current.catch(()=>{}).then(async()=>{await putEntry(entry)});
    serial.current=task;
    try{
      await task;
      if(rev===revision.current){draft.current=entry;dirty.current=false;try{if(token)clearRecovery(localStorage,token)}catch{}setStatus('Saved locally');setError('')}
      return true;
    }catch(e){setStatus('Not saved');setError(`Local save failed: ${errorText(e)}. Download a .flint copy before leaving.`);return false}
  },[]);
  const changed=useCallback((document:Project,take:Capture,visualRevision:number)=>{
    capture.current=take;
    if(!draft.current)return;
    const next=JSON.stringify(document),edited=next!==signature.current;
    if(!edited&&draft.current.thumbnail&&previewRevision.current===visualRevision)return;
    previewRevision.current=visualRevision;
    const meaningful=contentSignature(document),modified=meaningful!==content.current;
    content.current=meaningful;signature.current=next;revision.current++;
    draft.current={...draft.current,document,...(modified?{modifiedAt:Date.now()}:{})};
    if(modified){dirty.current=true;journalToken.current=crypto.randomUUID();clearTimeout(journalTimer.current);journalTimer.current=window.setTimeout(checkpoint,200)}
    setStatus('Unsaved changes');clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>void persist(),650);
  },[persist]);
  useEffect(()=>{
    if(!session||status==='Saved locally')return;
    const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};
    window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);
  },[session,status]);
  useEffect(()=>{const flush=()=>{if(dirty.current){checkpoint();void persist()}};const hidden=()=>{if(document.hidden)flush()};document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',flush);window.addEventListener('flint:checkpoint',flush);return()=>{document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',flush);window.removeEventListener('flint:checkpoint',flush)}},[persist]);
  const recover=async()=>{if(!recovery)return;try{const doc=normalizeProject(recovery.entry.document);const entry=newEntry({...doc,name:doc.name+' (Recovered)'});await putEntry(entry);clearRecovery(localStorage,recovery.token);setRecovery(undefined);await refresh();start(entry)}catch(e){setError('Recovery failed: '+errorText(e))}};
  const home=async()=>{
    const before=revision.current;
    if(!await persist())return;
    // Edits made during a pending transaction remain in the editor, never discarded by navigation.
    if(before!==revision.current){void persist();return}
    try{await refresh();if(before!==revision.current){void persist();return}setSession(null);draft.current=null;setError('')}catch(e){setError(errorText(e))}
  };
  const importFile=async(file:File)=>{
    setError('');setMessage('');
    try{
      const document=file.name.toLowerCase().endsWith('.flintpack')?await readProjectPackage(file,normalizeProject):normalizeProject(JSON.parse(await file.text()));
      const before=revision.current;
      if(session&&!await persist())return;
      if(session&&before!==revision.current){setError('The draft changed while opening. Save it, then try again.');return}
      const entry=newEntry(document);await putEntry(entry);
      if(session&&before!==revision.current){setError('File added to the library. The current draft changed; save it before switching.');return}
      start(entry);
    }catch(e){setError(`Could not open file: ${errorText(e)}`)}
  };
  const openModal=(m:Modal)=>{
    setError('');setDimensions(defaults);setName(m.kind==='rename'?m.entry.document.name:'Untitled project');setModal(m);
  };
  const saveModal=async(e:React.FormEvent)=>{
    e.preventDefault();if(!modal)return;setBusy(true);setError('');
    try{
      if(modal.kind==='settings'){await putDefaults(dimensions);setDefaults(dimensions)}
      else if(modal.kind==='delete'){await deleteEntry(modal.entry.id);await refresh()}
      else if(modal.kind==='rename'){await putEntry({...modal.entry,document:{...modal.entry.document,name:name.trim()},modifiedAt:Date.now()});await refresh()}
      else{const entry=newEntry({...makeProject(),...dimensions,name:name.trim()});await putEntry(entry);start(entry)}
      setModal(null);
    }catch(e){setError(`Could not save: ${errorText(e)}`)}finally{setBusy(false)}
  };
  const duplicate=async(entry:LibraryEntry)=>{
    try{await putEntry({...newEntry(structuredClone({...entry.document,name:`${entry.document.name} copy`})),thumbnail:entry.thumbnail});await refresh()}catch(e){setError(`Could not duplicate: ${errorText(e)}`)}
  };
  if(session)return <>
    <Editor key={session.id} initialProject={session.document} onDocumentChange={changed} onHome={home} onOpenFile={importFile} saveStatus={status}/>
    {message&&<div className="library-notice" role="status">{message}</div>}
    {error&&<div className="library-save-error" role="alert">{error}{error.startsWith('Local save failed')?<button onClick={()=>void persist()}>Retry save</button>:<button onClick={()=>setError('')}>Dismiss</button>}</div>}
  </>;
  const filtered=entries.filter(e=>e.document.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b)=>sort==='name'?a.document.name.localeCompare(b.document.name):sort==='oldest'?a.modifiedAt-b.modifiedAt:b.modifiedAt-a.modifiedAt);
  return <main className="library-home">
    <header className="library-top"><h1>Projects</h1><button aria-label="Settings" onClick={()=>openModal({kind:'settings'})}><Settings size={18}/><span>Settings</span></button></header>
    <section className="library-actions" aria-label="Library actions">
      <button className="library-primary" disabled={!ready} onClick={()=>openModal({kind:'new'})}><Plus size={18}/>New project</button>
      <button disabled={!ready} onClick={()=>importRef.current?.click()}><FolderOpen size={18}/>Open / import</button>
      <input ref={importRef} hidden type="file" aria-label="Open project file" accept=".flint,.flintpack,.json,application/json,application/octet-stream" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importFile(f)}}/>
      <span className="library-storage">Local library</span>
    </section>
    {error&&!modal&&<div className="library-error" role="alert">{error}{!ready?<button onClick={()=>void initialize()}>Retry library</button>:<button onClick={()=>setError('')}>Dismiss</button>}</div>}
    {ready&&recovery&&<div className="library-error" role="status">Unsaved checkpoint for {recovery.entry.document.name}. <button onClick={()=>void recover()}>Recover as copy</button><button onClick={()=>{try{clearRecovery(localStorage,recovery.token)}catch{}setRecovery(undefined)}}>Dismiss checkpoint</button></div>}
    <section className="library-recent" aria-labelledby="recent-heading">
      <div className="library-tools"><h2 id="recent-heading">Recent projects <span>{entries.length}</span></h2>
        <label className="library-search"><Search size={16}/><input aria-label="Search projects" placeholder="Search projects" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label className="library-sort"><span>Sort</span><select aria-label="Sort projects" value={sort} onChange={e=>setSort(e.target.value)}><option value="modified">Last modified</option><option value="oldest">Oldest modified</option><option value="name">Name A–Z</option></select></label>
      </div>
      {!ready?<p role="status">{error?'Library not loaded. Your data has not been removed.':'Loading local library…'}</p>:!entries.length?<div className="library-empty"><Film size={24}/><h3>No projects yet</h3><p>Create one or open a .flint file.</p></div>:!filtered.length?<div className="library-empty"><h3>No matching projects</h3><button onClick={()=>setQuery('')}>Clear search</button></div>:<ul className="library-grid">{filtered.map(entry=><li key={entry.id} className="library-item">
        <button className="library-open" aria-label={`Open ${entry.document.name}`} onClick={()=>start(entry)}>
          <span className="library-thumbnail">{entry.thumbnail?<img src={entry.thumbnail} alt={`Preview of ${entry.document.name}`}/>:<span className="library-no-preview"><Film size={24}/><span>{entry.document.layers.length?'Preview unavailable':'Empty composition'}</span></span>}</span>
          <span className="library-item-name">{entry.document.name}</span>
          <span className="library-item-date"><time dateTime={new Date(entry.modifiedAt).toISOString()}>{new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(entry.modifiedAt)}</time></span>
          <span className="library-item-spec">{entry.document.width} × {entry.document.height} · {entry.document.fps} fps · {entry.document.duration}s</span>
        </button>
        <div className="library-item-footer"><span>{hasSessionMedia(entry.document)?'Media references':'Local document'}</span><details className="library-item-menu" onClick={e=>{if((e.target as HTMLElement).closest('button'))e.currentTarget.open=false}} onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}><summary aria-label={`Actions for ${entry.document.name}`}><MoreHorizontal size={18}/></summary><div>
          <button onClick={()=>openModal({kind:'rename',entry})}><Pencil size={15}/>Rename</button>
          <button onClick={()=>void duplicate(entry)}><Copy size={15}/>Duplicate</button>
          <button onClick={()=>openModal({kind:'delete',entry})}><Trash2 size={15}/>Delete</button>
        </div></details></div>
      </li>)}</ul>}
    </section>
    <footer className="library-footnote">Stored in this browser. .flint documents reference media; .flintpack bundles media for transfer.</footer>
    {modal&&<Dialog title={modal.kind==='new'?'New project':modal.kind==='settings'?'Settings':modal.kind==='rename'?'Rename project':'Delete project'} onClose={()=>{if(!busy)setModal(null)}}>
      <form onSubmit={saveModal}>
        {modal.kind==='delete'?<p>Delete “{modal.entry.document.name}” from this browser? Downloaded files and other projects are not deleted. This cannot be undone.</p>:<>
          {modal.kind!=='settings'&&<label className="library-name-label">Name<input autoFocus required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>}
          {(modal.kind==='new'||modal.kind==='settings')&&<><p className="library-muted">{modal.kind==='settings'?'Defaults for new compositions. Existing projects are unchanged.':'Composition settings'}</p><DimensionFields value={dimensions} onChange={setDimensions}/></>}
          {modal.kind==='settings'&&<p className="library-muted">Changes save locally. Keep downloaded copies and original media; clearing browser data removes this library.</p>}
        </>}
        {error&&<p role="alert">{error}</p>}
        <div className="library-dialog-actions"><button type="button" disabled={busy} onClick={()=>setModal(null)}>Cancel</button><button className={modal.kind==='delete'?'library-danger':'library-primary'} disabled={busy||((modal.kind==='new'||modal.kind==='rename')&&!name.trim())}>{busy?'Saving…':modal.kind==='new'?'Create project':modal.kind==='delete'?'Delete permanently':'Save'}</button></div>
      </form>
    </Dialog>}
  </main>;
}
