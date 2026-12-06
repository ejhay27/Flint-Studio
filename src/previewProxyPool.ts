import {loadProxyBlob} from './proxyMedia';

export type ProxyPreviewContext={enabled:boolean;playing:boolean;quality:string;exporting:boolean;reading:boolean;nativeExport:boolean;precisionTool:boolean};
export function allowProxyPreview(c:ProxyPreviewContext):boolean{
 return c.enabled&&c.playing&&c.quality!=='Full'&&!c.exporting&&!c.reading&&!c.nativeExport&&!c.precisionTool;
}
type Entry={mediaId:string;video?:HTMLVideoElement;url?:string;failed:boolean};
/** Dedicated preview decoders, never shared with original or export media caches. */
export class PreviewProxyPool{
 private entries=new Map<string,Entry>();
 constructor(private notify:()=>void,private limit=3){}
 private dispose(id:string){
  const e=this.entries.get(id);if(!e)return;
  this.entries.delete(id);
  if(e.video){e.video.onloadeddata=null;e.video.onseeked=null;e.video.onerror=null;e.video.pause();e.video.removeAttribute('src');e.video.load()}
  if(e.url)URL.revokeObjectURL(e.url);
 }
 clear(){for(const id of this.entries.keys())this.dispose(id)}
 invalidate(mediaId:string){for(const [id,e] of this.entries)if(e.mediaId===mediaId)this.dispose(id)}
 retain(ids:ReadonlySet<string>){for(const id of this.entries.keys())if(!ids.has(id))this.dispose(id)}
 get size(){return this.entries.size}
 get(layerId:string,mediaId:string):HTMLVideoElement|undefined{
  let e=this.entries.get(layerId);
  if(e&&e.mediaId!==mediaId){this.dispose(layerId);e=undefined}
  if(e)return !e.failed?e.video:undefined;
  if([...this.entries.values()].filter(x=>!x.failed).length>=this.limit)return;
  const entry:Entry={mediaId,failed:false};
  this.entries.set(layerId,entry);
  const current=()=>this.entries.get(layerId)===entry;
  void loadProxyBlob(mediaId).then(blob=>{
   if(!current())return;
   if(!blob){entry.failed=true;this.notify();return}
   const v=document.createElement('video');
   entry.video=v;entry.url=URL.createObjectURL(blob);
   v.muted=true;v.playsInline=true;v.preload='auto';
   v.onloadeddata=()=>{if(current())this.notify()};
   v.onseeked=()=>{if(current())this.notify()};
   v.onerror=()=>{if(current()){this.dispose(layerId);this.entries.set(layerId,{mediaId,failed:true});this.notify()}};
   v.src=entry.url;
  }).catch(()=>{if(current()){this.dispose(layerId);this.entries.set(layerId,{mediaId,failed:true});this.notify()}});
 }
}
