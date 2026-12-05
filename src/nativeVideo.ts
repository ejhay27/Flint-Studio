import {isAndroidHost} from './nativeFiles';
import type {PixelFrame} from './cinematic';
type Reply={id:string;ok:boolean;detail?:string;error?:string};
type Bridge={postMessage:(data:string)=>void;onmessage:((event:MessageEvent<string>)=>void)|null};
const bridge=()=> (window as Window & {FlintVideo?:Bridge}).FlintVideo;
let busy=false,sequence=0;
export const nativeVideoAvailable=()=>isAndroidHost()&&!!bridge();
export async function openNativeVideo(settings:{width:number;height:number;fps:number;count:number;bitrate:number;name:string}){
 const host=bridge();if(!nativeVideoAvailable()||!host)throw Error('Native Android encoder unavailable');if(busy)throw Error('Native encoder busy');
 busy=true;let active=false;
 const send=(op:string,fields:Record<string,unknown>={},timeout=60000)=>new Promise<Reply>((resolve,reject)=>{
  const id=String(++sequence);const timer=setTimeout(()=>{host.onmessage=null;reject(Error('Android encoder timed out'))},timeout);
  host.onmessage=e=>{let r:Reply;try{r=JSON.parse(e.data)}catch{return}if(r.id!==id)return;clearTimeout(timer);host.onmessage=null;r.ok?resolve(r):reject(Error(r.error||'Android encoder failed'))};
  try{host.postMessage(JSON.stringify({id,op,...fields}))}catch(e){clearTimeout(timer);host.onmessage=null;reject(e)}
 });
 const release=()=>{active=false;busy=false;host.onmessage=null};
 try{
  const r=await send('begin',settings);active=true;
  return {
   codec:r.detail||'Android AVC',
   async frame(px:PixelFrame,index:number,aborted:()=>boolean){
    if(!active||px.width!==settings.width||px.height!==settings.height||px.data.length!==px.width*px.height*4)throw Error('Invalid native export frame');
    for(let i=0;i<px.data.length;i+=131072){
     if(aborted())throw Error('Export cancelled');
     const bytes=px.data.subarray(i,i+131072);let binary='';
     for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
     await send('chunk',{data:btoa(binary)});
    }
    if(aborted())throw Error('Export cancelled');
    await send('frame',{index});
   },
   async finish(){if(!active)throw Error('Native export closed');try{await send('finish',{},600000);release()}catch(e){throw e}},
   async dispose(){if(!active)return;try{await send('abort',{},10000)}catch{}finally{release()}}
  };
 }catch(e){release();throw e}
}
