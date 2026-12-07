import {isAndroidHost} from './nativeFiles';
type Reply={id:string;ok:boolean;error?:string;width?:number;height?:number;rotation?:number;timestampUs?:number;codec?:string;length?:number;data?:string};
type Bridge={postMessage:(data:string)=>void;onmessage:((e:MessageEvent<string>)=>void)|null};
const host=()=> (window as Window & {FlintSource?:Bridge}).FlintSource;
let busy=false,sequence=0;
export const nativeSourceAvailable=()=>isAndroidHost()&&!!host();
export async function decodeNativeSource(blob:Blob,timestampUs:number,maxSide=640,aborted=()=>false){
 const bridge=host();if(!nativeSourceAvailable()||!bridge)throw Error('Native source decoder unavailable');
 if(busy)throw Error('Source preview already active');
 if(blob.size<1||blob.size>128*1024*1024)throw Error('Native source preview limit is 128 MiB');
 if(!Number.isSafeInteger(timestampUs)||timestampUs<0||!Number.isInteger(maxSide)||maxSide<16||maxSide>1280)throw Error('Invalid source preview request');
 busy=true;let opened=false;
 const send=(op:string,fields:Record<string,unknown>={})=>new Promise<Reply>((resolve,reject)=>{
  const id=String(++sequence),timer=setTimeout(()=>{bridge.onmessage=null;reject(Error('Native source timed out'))},60000);
  bridge.onmessage=e=>{let r:Reply;try{r=JSON.parse(e.data)}catch{return}if(r.id!==id)return;clearTimeout(timer);bridge.onmessage=null;r.ok?resolve(r):reject(Error(r.error||'Native source decode failed'))};
  try{bridge.postMessage(JSON.stringify({id,op,...fields}))}catch(e){clearTimeout(timer);bridge.onmessage=null;reject(e)}
 });
 const check=()=>{if(aborted())throw Error('Source preview cancelled')};
 try{
  check();await send('begin',{size:blob.size});opened=true;
  for(let i=0;i<blob.size;i+=131072){check();const bytes=new Uint8Array(await blob.slice(i,i+131072).arrayBuffer());let binary='';for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));await send('chunk',{data:btoa(binary)})}
  check();const r=await send('decode',{timestampUs,maxSide});
  const width=r.width??0,height=r.height??0,length=r.length??0,pts=r.timestampUs??-1;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>maxSide||height>maxSide||length!==width*height*4||!Number.isSafeInteger(pts)||pts<timestampUs)throw Error('Invalid native decoded frame');
  const data=new Uint8ClampedArray(length);
  for(let offset=0;offset<length;offset+=131072){check();const chunk=await send('read',{offset});const raw=atob(chunk.data||'');if(raw.length!==Math.min(131072,length-offset))throw Error('Incomplete native frame');for(let i=0;i<raw.length;i++)data[offset+i]=raw.charCodeAt(i)}
  return {data,width,height,timestampUs:pts,rotation:r.rotation??0,codec:r.codec||'Android decoder'};
 }finally{if(opened){try{await send('release')}catch{}}bridge.onmessage=null;busy=false}
}
