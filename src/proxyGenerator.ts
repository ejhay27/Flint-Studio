import {loadMedia} from './projectPackage';
import {attachProxy,MAX_PROXY_BYTES,type ProxyInfo} from './proxyMedia';
import {VideoFrameProvider} from './mediaFrameProvider';
import {findAvcConfig} from './mp4Encoding';
import {decoderDescription,muxMp4,type Mp4Sample} from './mp4Muxer';
import {sleep} from './offlineExport';
import {generateNativeProxy,nativeProxyAvailable} from './nativeProxy';

export const PROXY_PRESETS=[360,480,720] as const;
export type ProxyPreset=typeof PROXY_PRESETS[number];
export const MAX_GENERATION_SECONDS=60;
export const MAX_NATIVE_GENERATION_SECONDS=120;
const MAX_SOURCE_BYTES=256*1024*1024;
const FPS=30;
let active:AbortController|null=null;
export function proxyGenerationAvailable(){return nativeProxyAvailable()||(typeof globalThis.VideoEncoder==='function'&&typeof globalThis.VideoFrame==='function')}
export function cancelProxyGeneration(){active?.abort()}
export function proxyDimensions(width:number,height:number,preset:ProxyPreset){
 if(!PROXY_PRESETS.includes(preset)||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<16||height<16)throw Error('Invalid proxy dimensions');
 const scale=Math.min(1,preset/Math.min(width,height),Math.floor(preset*16/9)/Math.max(width,height));
 const longCap=Math.floor(preset*16/9/2)*2;
 const even=(source:number,target:number,cap:number)=>Math.min(Math.floor(source/2)*2,cap,Math.round(target/2)*2);
 const w=even(width,width*scale,width>=height?longCap:preset),h=even(height,height*scale,height>=width?longCap:preset);
 if(w<16||h<16||w*h>=width*height||Math.abs(Math.log((w/h)/(width/height)))>.02)throw Error('Choose a smaller proxy preset for this source');
 return {width:w,height:h};
}
function ready(video:HTMLVideoElement,signal:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  let timer:ReturnType<typeof setTimeout>;
  const finish=(error?:Error)=>{clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);signal.removeEventListener('abort',cancelled);error?reject(error):resolve()};
  const loaded=()=>finish(),failed=()=>finish(Error('Original video cannot be decoded')),cancelled=()=>finish(Error('Proxy generation cancelled'));
  timer=setTimeout(()=>finish(Error('Video decoding timed out')),20000);
  video.addEventListener('loadeddata',loaded,{once:true});video.addEventListener('error',failed,{once:true});signal.addEventListener('abort',cancelled,{once:true});
  if(signal.aborted)cancelled();else if(video.readyState>=2)loaded();
 });
}
export async function generateProxy(mediaId:string,preset:ProxyPreset,onProgress:(fraction:number)=>void):Promise<ProxyInfo>{
 if(active)throw Error('Another proxy is being generated');
 if(!proxyGenerationAvailable())throw Error('H.264 generation unavailable on this device. Attach a proxy manually.');
 const controller=new AbortController();active=controller;const signal=controller.signal;
 const check=()=>{if(signal.aborted)throw Error('Proxy generation cancelled');if(document.hidden||Number((window as any).flintThermalStatus)>=3)throw Error('Proxy generation stopped for device safety')};
 const interrupt=()=>controller.abort();
 const visibility=()=>{if(document.hidden)interrupt()};
 const thermal=()=>{if(Number((window as any).flintThermalStatus)>=3)interrupt()};
 document.addEventListener('visibilitychange',visibility);window.addEventListener('flint:thermal',thermal);window.addEventListener('flint:memory',interrupt);
 const video=document.createElement('video'),canvas=document.createElement('canvas');
 let url:string|undefined,encoder:VideoEncoder|undefined;
 try{
  check();const original=await loadMedia(mediaId);check();
  if(!original||!original.size||original.size>MAX_SOURCE_BYTES)throw Error('Generation supports local originals up to 256 MiB');
  if(nativeProxyAvailable()){
   const blob=await generateNativeProxy(original,preset,signal,onProgress);check();onProgress(.95);
   const result=await attachProxy(mediaId,new File([blob],'native-proxy-'+preset+'p.mp4',{type:'video/mp4'}));onProgress(1);return result;
  }
  video.muted=true;video.playsInline=true;video.preload='auto';url=URL.createObjectURL(original);const waiting=ready(video,signal);video.src=url;await waiting;check();
  const duration=video.duration;
  if(!Number.isFinite(duration)||duration<=0||duration>MAX_GENERATION_SECONDS)throw Error('Generation supports clips up to 60 seconds');
  const {width,height}=proxyDimensions(video.videoWidth,video.videoHeight,preset);
  canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  const bitrate=Math.max(250000,Math.min(2500000,Math.floor(width*height*FPS*.08),Math.floor(original.size*6/duration)));
  const config=await findAvcConfig(VideoEncoder,width,height,FPS,bitrate);check();
  const samples:Mp4Sample[]=[];let avc:Uint8Array|undefined,error:Error|undefined,bytes=0;
  const frames=Math.ceil(duration*FPS);
  const durationUs=Math.round(duration*1e6);
  encoder=new VideoEncoder({output(chunk,meta){
   try{
    const next=decoderDescription(meta?.decoderConfig?.description);
    if(next){if(avc&&(next.length!==avc.length||next.some((v,i)=>v!==avc![i])))throw Error('Encoder configuration changed');avc=next}
    bytes+=chunk.byteLength;if(bytes>=Math.min(MAX_PROXY_BYTES,original.size))throw Error('Generated proxy exceeds size budget');
    const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
    const index=samples.length,expected=Math.round(index*1e6/FPS);
    if(chunk.timestamp!==expected||index>=frames)throw Error('Unexpected proxy encoder timestamps');
    const end=Math.min(durationUs,Math.round((index+1)*1e6/FPS));
    samples.push({data,timestamp:expected/1e6,duration:(end-expected)/1e6,keyframe:chunk.type==='key'});
   }catch(e){error=e instanceof Error?e:Error(String(e))}
  },error:e=>{error=e instanceof Error?e:Error(String(e))}});
  encoder.configure(config as VideoEncoderConfig);
  const provider=VideoFrameProvider.for(video,5000);
  let lastProgress=-1;
  for(let i=0;i<frames;i++){
   check();if(error)throw error;
   const start=Date.now();
   while(encoder.encodeQueueSize>=3){check();if(error)throw error;if(Date.now()-start>15000)throw Error('Encoder queue stalled');await sleep(5)}
   const ts=Math.round(i*1e6/FPS),end=Math.min(durationUs,Math.round((i+1)*1e6/FPS));
   if(end<=ts)throw Error('Invalid proxy sample duration');
   const sample=await provider.frameAt(ts/1e6);check();if(!sample.exact)throw Error('Source seek could not be confirmed');
   ctx.drawImage(video,0,0,width,height);
   const frame=new VideoFrame(canvas,{timestamp:ts,duration:end-ts});
   try{encoder.encode(frame,{keyFrame:i%60===0})}finally{frame.close()}
   const progress=Math.floor((i+1)/frames*90);if(progress!==lastProgress){lastProgress=progress;onProgress(progress/100)}
   if(i%4===0)await sleep(0);
  }
  let flushTimer:ReturnType<typeof setTimeout>|undefined;
  let abortFlush:()=>void=()=>{};
  try{await Promise.race([encoder.flush(),new Promise<never>((_,reject)=>{flushTimer=setTimeout(()=>reject(Error('Proxy encoder flush timed out')),30000);abortFlush=()=>reject(Error('Proxy generation cancelled'));signal.addEventListener('abort',abortFlush,{once:true})})])}finally{if(flushTimer)clearTimeout(flushTimer);signal.removeEventListener('abort',abortFlush)}
  check();if(error)throw error;if(!avc||samples.length!==frames)throw Error('Proxy encoder returned incomplete footage');
  const blob=muxMp4({width,height,video:samples,avc});check();
  if(blob.size>=original.size||blob.size>MAX_PROXY_BYTES)throw Error('Generated proxy exceeds size budget');
  onProgress(.95);
  // Attach validates the source and generated file again. Cancellation before
  // this final storage operation leaves any existing proxy unchanged.
  const result=await attachProxy(mediaId,new File([blob],'proxy-'+preset+'p.mp4',{type:'video/mp4'}));
  onProgress(1);return result;
 }finally{
  try{encoder?.close()}catch{}
  VideoFrameProvider.release(video);video.pause();video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);canvas.width=canvas.height=0;
  document.removeEventListener('visibilitychange',visibility);window.removeEventListener('flint:thermal',thermal);window.removeEventListener('flint:memory',interrupt);active=null;
 }
}
