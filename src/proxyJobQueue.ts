import type {ProxyInfo} from './proxyMedia';
import type {ProxyPreset} from './proxyGenerator';

export const MAX_PENDING_PROXY_JOBS=16;
export const MAX_PROXY_JOB_HISTORY=32;
export type ProxyJobInput={mediaId:string;name:string;preset:ProxyPreset};
export type ProxyJob=ProxyJobInput&{id:number;status:'queued'|'running'|'cancelling'|'complete'|'failed'|'cancelled';progress:number;error?:string;result?:ProxyInfo};
type Runner=(mediaId:string,preset:ProxyPreset,progress:(n:number)=>void)=>Promise<ProxyInfo>;
const pending=(j:ProxyJob)=>['queued','running','cancelling'].includes(j.status);
/** A single codec slot; queue owns no source blobs and never persists jobs. */
export class ProxyJobQueue{
 private jobs:ProxyJob[]=[];
 private listeners=new Set<(jobs:ProxyJob[])=>void>();
 private nextId=1;
 private current:ProxyJob|undefined;
 private blocked=false;
 constructor(private run:Runner,private abort:()=>void){}
 snapshot(){return this.jobs.map(j=>({...j}))}
 subscribe(listener:(jobs:ProxyJob[])=>void){this.listeners.add(listener);listener(this.snapshot());return ()=>{this.listeners.delete(listener)}}
 private emit(){const snapshot=this.snapshot();for(const f of this.listeners)f(snapshot)}
 private trim(){const finished=this.jobs.filter(j=>!pending(j));const remove=new Set(finished.slice(0,Math.max(0,finished.length-MAX_PROXY_JOB_HISTORY)).map(j=>j.id));this.jobs=this.jobs.filter(j=>!remove.has(j.id))}
 enqueue(items:readonly ProxyJobInput[]){
  if(this.blocked)throw Error('Pause playback or export before queuing proxies');
  const existing=new Set(this.jobs.filter(pending).map(j=>j.mediaId));
  let added=0,slots=MAX_PENDING_PROXY_JOBS-this.jobs.filter(pending).length;
  for(const item of items){
   if(slots<=0)break;
   if(!item.mediaId||existing.has(item.mediaId)||![360,480,720].includes(item.preset))continue;
   existing.add(item.mediaId);this.jobs.push({...item,id:this.nextId++,status:'queued',progress:0});slots--;added++;
  }
  this.emit();this.pump();return added;
 }
 cancel(id:number){
  const job=this.jobs.find(j=>j.id===id);if(!job)return;
  if(job.status==='queued'){job.status='cancelled';this.trim();this.emit()}
  else if(job===this.current&&job.status==='running'&&job.progress<.95){job.status='cancelling';this.emit();this.abort()}
 }
 cancelAll(){
  for(const job of this.jobs)if(job.status==='queued')job.status='cancelled';
  if(this.current?.status==='running'&&this.current.progress<.95){this.current.status='cancelling';this.abort()}
  this.trim();this.emit();
 }
 setBlocked(value:boolean){
  this.blocked=value;
  if(value)this.cancelAll();
  else this.pump();
 }
 clearFinished(){this.jobs=this.jobs.filter(pending);this.emit()}
 private pump(){
  if(this.blocked||this.current)return;
  const job=this.jobs.find(j=>j.status==='queued');if(!job)return;
  this.current=job;job.status='running';this.emit();
  void this.execute(job);
 }
 private async execute(job:ProxyJob){
  try{
   const result=await this.run(job.mediaId,job.preset,n=>{
    if(this.current!==job||!Number.isFinite(n))return;
    job.progress=Math.max(job.progress,Math.max(0,Math.min(1,n)));this.emit();
   });
   // If the final storage transaction already completed, report success truthfully.
   job.result=result;job.progress=1;job.status='complete';
  }catch(e){
   const error=e instanceof Error?e.message:String(e);
   job.status=job.status==='cancelling'||/cancelled/i.test(error)?'cancelled':'failed';job.error=error;
  }finally{
   this.current=undefined;this.trim();this.emit();this.pump();
  }
 }
}
