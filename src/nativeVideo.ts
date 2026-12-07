import {isAndroidHost} from './nativeFiles';
import type {PixelFrame} from './cinematic';
type Reply={id:string;ok:boolean;detail?:string;error?:string;binary?:boolean};
type Bridge={postMessage:(data:string|ArrayBuffer)=>void;onmessage:((event:MessageEvent<string>)=>void)|null};
const bridge=()=> (window as Window & {FlintVideo?:Bridge}).FlintVideo;
let busy=false,sequence=0;
export const nativeVideoAvailable=()=>isAndroidHost()&&!!bridge();
export async function openNativeVideo(settings:{width:number;height:number;fps:number;count:number;bitrate:number;name:string;audioSamples?:number;gallery?:boolean}){
 const host=bridge();if(!nativeVideoAvailable()||!host)throw Error('Native Android encoder unavailable');if(busy)throw Error('Native encoder busy');
 busy=true;let active=false;
 const send=(op:string,fields:Record<string,unknown>={},timeout=60000,bytes?:Uint8Array)=>new Promise<Reply>((resolve,reject)=>{
  const id=String(++sequence);const timer=setTimeout(()=>{host.onmessage=null;reject(Error('Android encoder timed out'))},timeout);
  host.onmessage=e=>{let r:Reply;try{r=JSON.parse(e.data)}catch{return}if(r.id!==id)return;clearTimeout(timer);host.onmessage=null;r.ok?resolve(r):reject(Error(r.error||'Android encoder failed'))};
  try{if(bytes){const packet=new Uint8Array(8+bytes.length);const header=new DataView(packet.buffer);header.setUint32(0,Number(id),true);header.setUint32(4,op==='chunk'?1:2,true);packet.set(bytes,8);host.postMessage(packet.buffer)}else host.postMessage(JSON.stringify({id,op,...fields}))}catch(e){clearTimeout(timer);host.onmessage=null;reject(e)}
 });
 const release=()=>{active=false;busy=false;host.onmessage=null};
 let binaryTransport=false;
 const sendBytes=async(op:string,data:Uint8Array,aborted:()=>boolean)=>{const step=binaryTransport?524288:131072;for(let i=0;i<data.length;i+=step){if(aborted())throw Error('Export cancelled');const bytes=data.subarray(i,i+step);if(binaryTransport){await send(op,{},60000,bytes);continue}let binary='';for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));await send(op,{data:btoa(binary)})}};
 try{
  const r=await send('begin',settings);active=true;binaryTransport=r.binary===true;
  let audioSent=0,audioReady=!settings.audioSamples;
  return {
   async audio(data:Uint8Array,aborted:()=>boolean){if(!active||audioReady||!data.length||data.length%4||audioSent+data.length/4>(settings.audioSamples??0))throw Error('Invalid PCM stream');await sendBytes('audioChunk',data,aborted);audioSent+=data.length/4},
   async finishAudio(){if(!active||audioReady||audioSent!==settings.audioSamples)throw Error('Incomplete PCM stream');await send('audioFinish');audioReady=true},
   codec:r.detail||'Android AVC',transport:binaryTransport?'binary':'base64',
   async frame(px:PixelFrame,index:number,aborted:()=>boolean){
    if(!active||!audioReady||px.width!==settings.width||px.height!==settings.height||px.data.length!==px.width*px.height*4)throw Error('Invalid native export frame');
    await sendBytes('chunk',px.data,aborted);
    if(aborted())throw Error('Export cancelled');
    await send('frame',{index});
   },
   async finish(){if(!active||!audioReady)throw Error('Native export closed');try{await send('finish',{},600000);release()}catch(e){throw e}},
   async dispose(){if(!active)return;try{await send('abort',{},10000)}catch{}finally{release()}}
  };
 }catch(e){release();throw e}
}
