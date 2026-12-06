import {normalizeAssets} from './assetCatalog';
import type {Layer, Project} from './workspace';

const MAGIC='FLINTPK1';
const MAX_MANIFEST=16*1024*1024;
const MAX_ASSETS=4096;
type MediaRecord={id:string;blob:Blob};
type Asset={id:string;size:number;type:string};
type Manifest={version:1;project:Project;assets:Asset[]};
export type MediaReader=(layer:Layer)=>Promise<Blob|undefined>;

function db():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open('flint-media-assets',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('media',{keyPath:'id'});
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error||new Error('Media storage unavailable'));
    r.onblocked=()=>reject(new Error('Media storage blocked'));
  });
}
async function transact<T>(mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const database=await db();
  return new Promise((resolve,reject)=>{
    try{
      const tx=database.transaction('media',mode);
      const request=run(tx.objectStore('media'));
      tx.oncomplete=()=>{database.close();resolve(request.result)};
      tx.onabort=tx.onerror=()=>{database.close();reject(tx.error||request.error||new Error('Media storage failed'))};
    }catch(e){database.close();reject(e)}
  });
}
export async function storeMedia(blob:Blob,id=crypto.randomUUID()):Promise<string>{
  await transact('readwrite',s=>s.put({id,blob} satisfies MediaRecord));return id;
}
export async function loadMedia(id:string):Promise<Blob|undefined>{
  const r=await transact('readonly',s=>s.get(id)) as MediaRecord|undefined;
  return r?.blob;
}
export async function hasMedia(id:string):Promise<boolean>{return (await transact('readonly',s=>s.getKey(id)))!==undefined}
const isMedia=(l:Layer)=>['image','video','audio'].includes(l.kind);
async function mapLayers(layers:Layer[],map:(l:Layer)=>Promise<Layer>):Promise<Layer[]>{
  const out:Layer[]=[];
  for(const l of layers){
    const next=await map(l);
    out.push(l.compLayers?{...next,compLayers:await mapLayers(l.compLayers,map)}:next);
  }
  return out;
}
export async function readLocalMedia(l:Layer):Promise<Blob|undefined>{
  if(l.mediaId){const saved=await loadMedia(l.mediaId);if(saved)return saved}
  if(l.src?.startsWith('blob:')){
    try{const r=await fetch(l.src);if(r.ok)return r.blob()}catch{}
  }
  return undefined;
}
/** Header + bounded UTF-8 manifest + raw Blob slices. No base64 inflation. */
export async function createProjectPackage(project:Project,read:MediaReader=readLocalMedia):Promise<Blob>{
  const assets:Asset[]=[],blobs:Blob[]=[],seen=new Map<string,string>();
  const layers=await mapLayers(project.layers,async l=>{
    if(!isMedia(l)||l.src?.startsWith('data:'))return l;
    const key=l.mediaId||l.src||l.assetId||l.id;
    let asset=seen.get(key);
    if(!asset){
      const blob=await read(l);
      if(!blob)throw new Error('Cannot package missing or external media: '+(l.fileName||l.name));
      if(assets.length>=MAX_ASSETS)throw new Error('Too many media assets');
      asset='asset-'+assets.length;
      seen.set(key,asset);
      assets.push({id:asset,size:blob.size,type:blob.type});
      blobs.push(blob);
    }
    return {...l,src:undefined,assetId:undefined,mediaId:asset};
  });
  const catalog=project.assets?normalizeAssets(project.assets):undefined;
  if(catalog)for(const entry of catalog){let key=seen.get(entry.mediaId);if(!key){const blob=await read({id:entry.mediaId,kind:entry.kind,mediaId:entry.mediaId,name:entry.name,fileName:entry.name} as Layer);if(!blob)throw Error('Cannot package missing or external media: '+entry.name);if(assets.length>=MAX_ASSETS)throw Error('Too many media assets');key='asset-'+assets.length;seen.set(entry.mediaId,key);assets.push({id:key,size:blob.size,type:blob.type});blobs.push(blob)}entry.mediaId=key}
  const manifest=new TextEncoder().encode(JSON.stringify({version:1,project:{...project,layers,...(catalog?{assets:catalog}:{})},assets} satisfies Manifest));
  if(manifest.byteLength>MAX_MANIFEST)throw new Error('Project manifest too large');
  const header=new Uint8Array(12);
  header.set(new TextEncoder().encode(MAGIC));
  new DataView(header.buffer).setUint32(8,manifest.byteLength,true);
  return new Blob([header,manifest,...blobs],{type:'application/octet-stream'});
}
export async function readProjectPackage(file:Blob,normalize:(v:unknown)=>Project,write:(blob:Blob)=>Promise<string>=storeMedia):Promise<Project>{
  if(file.size<12)throw new Error('Invalid Flint package');
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(new TextDecoder().decode(header.subarray(0,8))!==MAGIC)throw new Error('Invalid Flint package signature');
  const length=new DataView(header.buffer).getUint32(8,true);
  if(!length||length>MAX_MANIFEST||length>file.size-12)throw new Error('Invalid package manifest size');
  const manifest=JSON.parse(await file.slice(12,12+length).text()) as Manifest;
  if(!manifest||manifest.version!==1||!Array.isArray(manifest.assets)||manifest.assets.length>MAX_ASSETS)throw new Error('Unsupported Flint package');
  const project=normalize(manifest.project),assets=new Map<string,Blob>();
  let offset=12+length;
  for(const a of manifest.assets){
    if(!a||typeof a.id!=='string'||!/^asset-\d+$/.test(a.id)||assets.has(a.id)||!Number.isSafeInteger(a.size)||a.size<0||a.size>file.size-offset||typeof a.type!=='string'||a.type.length>256)throw new Error('Invalid package asset');
    assets.set(a.id,file.slice(offset,offset+a.size,a.type));offset+=a.size;
  }
  if(offset!==file.size)throw new Error('Unexpected package data');
  // Validate all references before writing any bytes.
  await mapLayers(project.layers,async l=>{
    if(isMedia(l)&&!l.src?.startsWith('data:')&&(!l.mediaId||!assets.has(l.mediaId)))throw new Error('Missing packaged asset: '+l.name);
    return l;
  });
  const catalog=project.assets?normalizeAssets(project.assets):undefined;
  if(catalog)for(const a of catalog)if(!assets.has(a.mediaId))throw Error('Missing packaged asset: '+a.name);
  const ids=new Map<string,string>();
  for(const [id,blob] of assets)ids.set(id,await write(blob));
  const layers=await mapLayers(project.layers,async l=>isMedia(l)&&!l.src?.startsWith('data:')?{...l,src:undefined,assetId:undefined,mediaId:ids.get(l.mediaId!)}:l);
  return {...project,layers,...(catalog?{assets:catalog.map(a=>({...a,mediaId:ids.get(a.mediaId)!}))}:{})};
}
