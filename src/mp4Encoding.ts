import {sleep,resampleChannel,type PcmSource} from './offlineExport';
import {decoderDescription,type Mp4Sample} from './mp4Muxer';
export const AVC_CODECS=['avc1.42E01F','avc1.42E028','avc1.42E02A','avc1.42E033','avc1.42E034'];
export async function findAvcConfig(VE:any,width:number,height:number,fps:number,bitrate:number){
 if(width%2||height%2)throw new Error('H.264 export requires even width and height');
 const blocks=Math.ceil(width/16)*Math.ceil(height/16);
 const limits=[[3600,108000],[8192,245760],[8704,522240],[36864,983040],[36864,2073600]];
 for(let i=0;i<AVC_CODECS.length;i++){
  if(blocks>limits[i][0]||blocks*fps>limits[i][1])continue;
  const config={codec:AVC_CODECS[i],width,height,framerate:fps,bitrate,latencyMode:'realtime',avc:{format:'avc'}};
  try{if((await VE.isConfigSupported(config))?.supported)return config}catch{}
 }
 throw new Error('H.264 encoder unavailable for these dimensions/frame rate; use WebM or lower resolution');
}
export async function encodeAacPcm(pcm:PcmSource,startSec:number,endSec:number,signal:{aborted:boolean},AE:any=(globalThis as any).AudioEncoder,AD:any=(globalThis as any).AudioData){
 if(typeof AE!=='function'||typeof AD!=='function')throw new Error('AAC encoder unavailable; use WebM or turn off audio explicitly');
 const rate=48000,channels=Math.min(2,Math.max(1,pcm.numberOfChannels));
 const config={codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:channels,bitrate:128000};
 if(!(await AE.isConfigSupported(config))?.supported)throw new Error('AAC-LC encoding unsupported; use WebM or turn off audio explicitly');
 const source=Array.from({length:channels},(_,i)=>resampleChannel(pcm.getChannelData(i),pcm.sampleRate,rate));
 const start=Math.max(0,Math.round(startSec*rate)),end=Math.min(source[0].length,Math.round(endSec*rate));
 const samples:Mp4Sample[]=[];let description:Uint8Array|undefined,err:Error|undefined;
 const encoder=new AE({output:(chunk:any,meta:any)=>{
  try{
   const next=decoderDescription(meta?.decoderConfig?.description);
   if(next){if(description&&(next.length!==description.length||next.some((v,i)=>v!==description![i])))throw new Error('AAC configuration changed during export');description=next}
   const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
   samples.push({data,timestamp:chunk.timestamp/1e6,duration:(chunk.duration??Math.round(1024*1e6/rate))/1e6,keyframe:true});
  }catch(e){err=e instanceof Error?e:new Error(String(e))}
 },error:(e:Error)=>{err=e}});
 try{
  encoder.configure(config);
  for(let pos=start;pos<end;pos+=1024){
   if(signal.aborted)throw new Error('Export cancelled');
   while(encoder.encodeQueueSize>=8){if(err)throw err;if(signal.aborted)throw new Error('Export cancelled');await sleep(1)}
   if(err)throw err;
   const count=Math.min(1024,end-pos),data=new Float32Array(1024*channels);
   for(let c=0;c<channels;c++)data.set(source[c].subarray(pos,pos+count),c*1024);
   const frame=new AD({format:'f32-planar',sampleRate:rate,numberOfFrames:1024,numberOfChannels:channels,timestamp:Math.round((pos-start)*1e6/rate),data});
   try{encoder.encode(frame)}finally{frame.close()}
  }
  await encoder.flush();if(err)throw err;if(signal.aborted)throw new Error('Export cancelled');
 }finally{try{encoder.close()}catch{}}
 if(!description||!samples.length)throw new Error('AAC encoder returned no decoder configuration or audio');
 // AAC implementations may report a negative priming timestamp. Rebase the
 // encoded packet clock; sample-accurate encoder priming/edit lists are future work.
 const origin=samples[0].timestamp;
 for(const s of samples)s.timestamp-=origin;
 return {samples,config:description,rate,channels};
}
