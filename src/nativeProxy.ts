import {isAndroidHost} from './nativeFiles';
type Reply={id:string;ok:boolean;error?:string;progress?:number;size?:number;data?:string};
type Bridge={postMessage:(message:string)=>void;onmessage:((event:MessageEvent<string>)=>void)|null};
const host=()=> (window as Window & {FlintProxy?:Bridge}).FlintProxy;
const CHUNK=131072;
let busy=false,sequence=0;
export const nativeProxyAvailable=()=>typeof window!=='undefined'&&isAndroidHost()&&!!host();
export async function generateNativeProxy(original:Blob,preset:number,signal:AbortSignal,onProgress:(fraction:number)=>void):Promise<Blob>{
 const bridge=host();if(!nativeProxyAvailable()||!bridge)throw Error('Native proxy bridge unavailable');
 if(busy)throw Error('Native proxy worker busy');
 if(!original.size||original.size>256*1024*1024||![360,480,720].includes(preset))throw Error('Invalid native proxy request');
 busy=true;let opened=false;
 const check=()=>{if(signal.aborted)throw Error('Proxy generation cancelled')};
 const cancel=()=>{try{bridge.postMessage(JSON.stringify({id:'cancel-'+(++sequence),op:'cancel'}))}catch{}};
 const send=(op:string,fields:Record<string,unknown>={},timeout=60000)=>new Promise<Reply>((resolve,reject)=>{
  const id=String(++sequence);
  const timer=setTimeout(()=>{bridge.onmessage=null;cancel();reject(Error('Native proxy request timed out'))},timeout);
  bridge.onmessage=e=>{let r:Reply;try{r=JSON.parse(e.data)}catch{return}if(r.id!==id)return;
   if(r.ok&&typeof r.progress==='number'){onProgress(Math.max(.1,Math.min(.9,r.progress)));return}
   clearTimeout(timer);bridge.onmessage=null;r.ok?resolve(r):reject(Error(r.error||'Native proxy failed'));
  };
  try{bridge.postMessage(JSON.stringify({id,op,...fields}))}catch(e){clearTimeout(timer);bridge.onmessage=null;reject(e)}
 });
 signal.addEventListener('abort',cancel,{once:true});
 try{
  check();await send('begin',{size:original.size});opened=true;
  for(let offset=0;offset<original.size;offset+=CHUNK){
   check();const bytes=new Uint8Array(await original.slice(offset,offset+CHUNK).arrayBuffer());let data='';
   for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
   check();await send('chunk',{data:btoa(data)});onProgress(.1*Math.min(1,(offset+bytes.length)/original.size));
  }
  check();const result=await send('transcode',{preset},660000);check();
  const size=result.size??0;if(!Number.isSafeInteger(size)||size<1||size>64*1024*1024||size>=original.size)throw Error('Invalid native proxy output length');
  const parts:BlobPart[]=[];
  for(let offset=0;offset<size;offset+=CHUNK){
   check();const r=await send('read',{offset});const raw=atob(r.data||'');
   if(raw.length!==Math.min(CHUNK,size-offset))throw Error('Incomplete native proxy output');
   const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   parts.push(bytes);onProgress(.9+.04*Math.min(1,(offset+raw.length)/size));
  }
  check();await send('release');opened=false;check();
  return new Blob(parts,{type:'video/mp4'});
 }finally{
  if(opened)cancel();signal.removeEventListener('abort',cancel);bridge.onmessage=null;busy=false;
 }
}
