import type {LibraryEntry} from './projectLibrary';
const KEY='flint-recovery-v1',LIMIT=512*1024;
export type Recovery={token:string;entry:LibraryEntry};
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function readRecovery(storage:StorageLike):Recovery|undefined{
 try{const raw=storage.getItem(KEY);if(!raw||raw.length>LIMIT)return;const r=JSON.parse(raw) as Recovery;
 if(typeof r.token!=='string'||typeof r.entry?.id!=='string'||!Number.isFinite(r.entry.modifiedAt)||typeof r.entry.document?.name!=='string'||!Array.isArray(r.entry.document.layers))return;
 return r}catch{return undefined}
}
export function writeRecovery(storage:StorageLike,entry:LibraryEntry,token:string):boolean{
 try{const raw=JSON.stringify({token,entry:{...entry,thumbnail:undefined}},(k,v)=>k==='src'&&typeof v==='string'&&v.startsWith('blob:')?undefined:v);
 if(raw.length>LIMIT)return false;storage.setItem(KEY,raw);return true}catch{return false}
}
export function clearRecovery(storage:StorageLike,token:string){
 try{if(readRecovery(storage)?.token===token)storage.removeItem(KEY)}catch{}
}
