import type {Project, Layer} from './workspace';

export type LibraryEntry = {
  id: string; document: Project; createdAt: number; modifiedAt: number;
  thumbnail?: string;
};
export type Defaults = Pick<Project, 'width'|'height'|'fps'|'duration'>;
export const defaultSettings: Defaults = {width:1920,height:1080,fps:30,duration:15};

function database() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open('flint-library',1);
    r.onupgradeneeded=()=>{
      r.result.createObjectStore('jobs',{keyPath:'id'});
      r.result.createObjectStore('settings',{keyPath:'key'});
    };
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error||new Error('Local storage is unavailable'));
    r.onblocked=()=>reject(new Error('Close other tabs and retry local storage'));
  });
}
async function transaction<T>(store:'jobs'|'settings', mode:IDBTransactionMode, run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T> {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode);
    let request:IDBRequest<T>;
    try{request=run(tx.objectStore(store))}catch(e){tx.abort();db.close();reject(e);return}
    tx.oncomplete=()=>{db.close();resolve(request.result)};
    tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||request.error||new Error('Local save failed'))};
  });
}
export const listEntries=()=>transaction('jobs','readonly',s=>s.getAll()) as Promise<LibraryEntry[]>;
export const putEntry=(entry:LibraryEntry)=>transaction('jobs','readwrite',s=>s.put(entry));
export const deleteEntry=(id:string)=>transaction('jobs','readwrite',s=>s.delete(id));
export const getDefaults=async():Promise<Defaults>=>{
  const record=await transaction('settings','readonly',s=>s.get('defaults')) as {value?:Partial<Defaults>}|undefined;
  return {...defaultSettings,...record?.value};
};
export const putDefaults=(value:Defaults)=>transaction('settings','readwrite',s=>s.put({key:'defaults',value}));
export const newEntry=(document:Project):LibraryEntry=>({id:crypto.randomUUID(),document,createdAt:Date.now(),modifiedAt:Date.now()});

// One-time, non-destructive migration. A stable id makes interrupted retries idempotent.
export async function migrateLegacy(normalize:(p:unknown)=>Project) {
  const done=await transaction('settings','readonly',s=>s.get('legacy-migrated'));
  if(done)return;
  const old=await new Promise<unknown>((resolve,reject)=>{
    const r=indexedDB.open('flint-workspace',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('projects');
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{
      const db=r.result,tx=db.transaction('projects'),q=tx.objectStore('projects').get('autosave');
      q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
      tx.oncomplete=()=>db.close();
    };
  });
  if(old){
    const existing=await transaction('jobs','readonly',s=>s.get('legacy-autosave'));
    if(!existing)await putEntry({...newEntry(normalize(old)),id:'legacy-autosave'});
  }
  await transaction('settings','readwrite',s=>s.put({key:'legacy-migrated',value:true}));
}
export function allLayers(layers:Layer[]):Layer[] {
  return layers.flatMap(l=>[l,...allLayers(l.compLayers||[])]);
}
export const hasSessionMedia=(p:Project)=>allLayers(p.layers).some(l=>l.src?.startsWith('blob:'));
export function replaceSource(layers:Layer[],src:string|undefined,patch:Partial<Layer>,targetId?:string):Layer[] {
  return layers.map(l=>({...l,...((src?l.src===src:l.id===targetId)?patch:{}),...(l.compLayers?{compLayers:replaceSource(l.compLayers,src,patch,targetId)}:{})}));
}
