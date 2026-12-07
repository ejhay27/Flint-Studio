/** Android document export. Only the installed, origin-restricted host exposes
 * this bridge; ordinary browser sessions keep their download behavior. */
type HostReply={id:string;ok:boolean;error?:string};
type FileHost={postMessage:(data:string)=>void;onmessage:((event:MessageEvent<string>)=>void)|null};
const host=()=> (window as Window & {FlintFiles?:FileHost}).FlintFiles;
let sequence=0,busy=false;
export const isAndroidHost=()=>location.origin==='https://appassets.androidplatform.net';
export async function saveDocument(data:string|Blob,name:string,type:string,gallery=false):Promise<void>{
 const blob=typeof data==='string'?new Blob([data],{type}):data;
 if(!isAndroidHost()){
  const url=URL.createObjectURL(blob);const link=document.createElement('a');
  link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),2000);return;
 }
 const bridge=host();if(!bridge)throw Error('Update Android System WebView to enable exports');
 if(busy)throw Error('Another save is active');
 if(blob.size>2*1024*1024*1024)throw Error('Android save limit is 2 GiB');
 busy=true;let opened=false;
 const send=(op:string,fields:Record<string,unknown>={},timeout=60000)=>new Promise<void>((resolve,reject)=>{
  const id=String(++sequence);
  const timer=window.setTimeout(()=>{bridge.onmessage=null;reject(Error('Android save timed out'))},timeout);
  bridge.onmessage=event=>{let result:HostReply;try{result=JSON.parse(event.data)}catch{return}if(result.id!==id)return;
   clearTimeout(timer);bridge.onmessage=null;result.ok?resolve():reject(Error(result.error||'Android save failed'));
  };
  try{bridge.postMessage(JSON.stringify({id,op,...fields}))}catch(e){clearTimeout(timer);bridge.onmessage=null;reject(e)}
 });
 try{
  await send('begin',{name:name.slice(0,180),mime:type,size:blob.size,gallery},600000);opened=true;
  for(let i=0;i<blob.size;i+=131072){
   const bytes=new Uint8Array(await blob.slice(i,i+131072).arrayBuffer());
   let binary='';for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
   await send('chunk',{data:btoa(binary)});
  }
  await send('finish');opened=false;
 }catch(e){if(opened){try{await send('abort',{},5000)}catch{}}throw e}
 finally{bridge.onmessage=null;busy=false}
}
