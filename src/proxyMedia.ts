/** Local, disposable proxy assets. Original media and portable projects are untouched. */
import {loadMedia} from './projectPackage';
export const MAX_PROXY_BYTES=64*1024*1024;
export const MAX_PROXY_CACHE_BYTES=512*1024*1024;
export const MAX_PROXY_COUNT=64;
export type VideoMeta={width:number;height:number;duration:number};
export type ProxyInfo={mediaId:string;name:string;size:number;sourceSize:number;source:VideoMeta;proxy:VideoMeta;createdAt:number};
type ProxyRecord=ProxyInfo&{blob:Blob};
export type ProxyCacheSummary={count:number;bytes:number;projectCount:number;projectBytes:number};
export function summarizeProxyCache(records:readonly Pick<ProxyInfo,'mediaId'|'size'>[],projectIds:ReadonlySet<string>):ProxyCacheSummary{
 let count=0,bytes=0,projectCount=0,projectBytes=0;
 for(const r of records){
  if(!Number.isSafeInteger(r.size)||r.size<0)continue;
  count++;bytes+=r.size;
  if(projectIds.has(r.mediaId)){projectCount++;projectBytes+=r.size}
 }
 return {count,bytes,projectCount,projectBytes};
}

export function validateProxy(source:VideoMeta,proxy:VideoMeta,size:number,sourceSize:number){
 const valid=(m:VideoMeta)=>Number.isSafeInteger(m.width)&&m.width>0&&Number.isSafeInteger(m.height)&&m.height>0&&Number.isFinite(m.duration)&&m.duration>0;
 if(!valid(source)||!valid(proxy))throw Error('Invalid video metadata');
 if(!Number.isSafeInteger(size)||size<1||size>MAX_PROXY_BYTES||size>=sourceSize)throw Error('Proxy must be smaller than the original and at most 64 MiB');
 if(Math.max(proxy.width,proxy.height)>1280||proxy.width>source.width||proxy.height>source.height||proxy.width*proxy.height>=source.width*source.height)throw Error('Choose a lower-resolution proxy with a long edge of at most 1280 pixels');
 if(Math.abs(Math.log((proxy.width/proxy.height)/(source.width/source.height)))>.02)throw Error('Proxy aspect ratio differs from original');
 if(Math.abs(proxy.duration-source.duration)>.1)throw Error('Proxy duration differs from original by more than 100 ms');
}
function inspectVideo(blob:Blob):Promise<VideoMeta>{
 return new Promise((resolve,reject)=>{
  const video=document.createElement('video'),url=URL.createObjectURL(blob);
  let timer:ReturnType<typeof setTimeout>;
  const done=(error?:Error)=>{
   clearTimeout(timer);video.onloadeddata=null;video.onerror=null;
   const meta={width:video.videoWidth,height:video.videoHeight,duration:video.duration};
   video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
   error?reject(error):resolve(meta);
  };
  video.muted=true;video.playsInline=true;video.preload='auto';
  video.onloadeddata=()=>done();video.onerror=()=>done(Error('Video cannot be decoded on this device'));
  timer=setTimeout(()=>done(Error('Video inspection timed out')),20000);
  video.src=url;
 });
}
function db():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('flint-preview-proxies',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('proxies',{keyPath:'mediaId'});
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(r.error||Error('Proxy cache unavailable'));
  r.onblocked=()=>reject(Error('Proxy cache blocked'));
 });
}
function info(r:ProxyRecord):ProxyInfo{const {blob,...rest}=r;return rest}
export async function listProxyInfo():Promise<ProxyInfo[]>{
 const database=await db();
 try{return await new Promise((resolve,reject)=>{
  const tx=database.transaction('proxies','readonly'),request=tx.objectStore('proxies').getAll();
  tx.oncomplete=()=>resolve((request.result as ProxyRecord[]).map(info));
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('Cannot read proxy cache'));
 })}finally{database.close()}
}
export async function attachProxy(mediaId:string,file:File):Promise<ProxyInfo>{
 if(!mediaId||mediaId.length>256)throw Error('Invalid source media ID');
 if(file.size<1||file.size>MAX_PROXY_BYTES)throw Error('Proxy file limit is 64 MiB');
 const original=await loadMedia(mediaId);
 if(!original)throw Error('Relink the original video first');
 const source=await inspectVideo(original),proxy=await inspectVideo(file);
 validateProxy(source,proxy,file.size,original.size);
 const record:ProxyRecord={mediaId,name:file.name.slice(0,160),size:file.size,sourceSize:original.size,source,proxy,createdAt:Date.now(),blob:file};
 const database=await db();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=database.transaction('proxies','readwrite'),store=tx.objectStore('proxies'),request=store.getAll();
  let failure:Error|undefined;
  request.onsuccess=()=>{
   const others=(request.result as ProxyRecord[]).filter(r=>r.mediaId!==mediaId);
   if(others.length>=MAX_PROXY_COUNT||others.reduce((n,r)=>n+r.size,0)+record.size>MAX_PROXY_CACHE_BYTES){
    failure=Error('Proxy cache is full. Remove an unused proxy first.');tx.abort();return;
   }
   store.put(record);
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=tx.onerror=()=>reject(failure||tx.error||Error('Cannot save proxy'));
 })}finally{database.close()}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('flint:proxy-change',{detail:mediaId}));
 return info(record);
}
export async function removeProxy(mediaId:string):Promise<void>{
 const database=await db();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=database.transaction('proxies','readwrite');tx.objectStore('proxies').delete(mediaId);
  tx.oncomplete=()=>resolve();
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('Cannot remove proxy'));
 })}finally{database.close()}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('flint:proxy-change',{detail:mediaId}));
}
/** Metadata validation is not a content or frame-timing equivalence guarantee. */

export async function loadProxyBlob(mediaId:string):Promise<Blob|undefined>{
 const database=await db();
 try{return await new Promise((resolve,reject)=>{
  const tx=database.transaction('proxies','readonly'),request=tx.objectStore('proxies').get(mediaId);
  tx.oncomplete=()=>resolve((request.result as ProxyRecord|undefined)?.blob);
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('Cannot load proxy'));
 })}finally{database.close()}
}

/** Explicit project-scoped removal only. Shared IDs may also be used by other projects;
 * only regenerable proxies are affected, never the originals. A single transaction
 * prevents partially cleared sets on failure. */
export async function removeProjectProxies(mediaIds:readonly string[]):Promise<number>{
 const ids=new Set(mediaIds.filter(id=>typeof id==='string'&&id.length>0&&id.length<=256));
 if(!ids.size)return 0;
 const database=await db();
 const removed:string[]=[];
 try{await new Promise<void>((resolve,reject)=>{
  const tx=database.transaction('proxies','readwrite'),store=tx.objectStore('proxies');
  const request=store.openKeyCursor();
  request.onsuccess=()=>{
   const cursor=request.result;if(!cursor)return;
   if(typeof cursor.primaryKey==='string'&&ids.has(cursor.primaryKey)){
    removed.push(cursor.primaryKey);store.delete(cursor.primaryKey);
   }
   cursor.continue();
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('Cannot clear project proxies'));
 })}finally{database.close()}
 if(removed.length&&typeof window!=='undefined')window.dispatchEvent(new CustomEvent('flint:proxy-change',{detail:null}));
 return removed.length;
}
