/** Preview-only policy. Offline rendering retains its requested resolution and clock. */
export function previewTick(elapsedMs:number,fps:number,carryMs:number){
 const step=1000/Math.max(1,Math.min(120,fps));
 const elapsed=Math.min(250,Math.max(0,elapsedMs))+Math.max(0,carryMs);
 const frames=Math.floor(elapsed/step);
 return {frames,carryMs:elapsed-frames*step};
}
export function previewBackingSize(width:number,height:number,deviceRatio:number,quality:string,mobile:boolean){
 const ratio=Math.max(.5,Math.min(deviceRatio||1,quality==='Full'?(mobile?1.5:2):quality==='Half'?1:.65));
 const cap=mobile&&quality!=='Full'?1280:4096;
 const effective=Math.min(ratio,cap/Math.max(1,width,height));
 return {ratio:effective,width:Math.max(1,Math.floor(width*effective)),height:Math.max(1,Math.floor(height*effective))};
}
export function keepDecodedMedia(kind:string,start:number,duration:number,frame:number,fps:number,active:boolean,quality:AdaptiveQuality='Full'){
 if(kind==='audio'||active)return true;
 // Draft playback retains a smaller window of inactive video decoders.
 const margin=Math.max(1,fps*(kind==='video'&&quality==='Draft'?1:2));
 return frame>=start-margin&&frame<start+duration+margin;
}

/** Cap intermediate composition targets as well as the visible canvas. */
export function previewCompositionScale(width:number,height:number,quality:string,mobile:boolean,exporting:boolean){
 if(exporting)return 1;
 const base=quality==='Draft'?.5:quality==='Half'?.75:1;
 if(!mobile||quality==='Full')return base;
 const cap=quality==='Draft'?960:1280;
 return Math.min(base,cap/Math.max(1,width,height));
}

export type AdaptiveQuality='Full'|'Half'|'Draft';
export type AdaptiveState={quality:AdaptiveQuality;ema:number;slow:number;fast:number;lastChange:number};
export function initialAdaptive(mobile:boolean):AdaptiveState{return {quality:mobile?'Half':'Full',ema:0,slow:0,fast:0,lastChange:-Infinity}}
const levels:AdaptiveQuality[]=['Draft','Half','Full'];
/** Android PowerManager thermal status: 2 moderate, 3 severe and above. Unknown is uncapped. */
export function thermalPreviewLimit(status:unknown):AdaptiveQuality{
 return typeof status==='number'&&Number.isInteger(status)&&status>=0&&status<=6
  ?status>=3?'Draft':status===2?'Half':'Full':'Full';
}
export function capAdaptiveQuality(quality:AdaptiveQuality,limit:AdaptiveQuality):AdaptiveQuality{
 return levels[Math.min(levels.indexOf(quality),levels.indexOf(limit))];
}
export function resetAdaptiveSamples(state:AdaptiveState,now:number):AdaptiveState{
 return {...state,ema:0,slow:0,fast:0,lastChange:Math.max(state.lastChange,now)};
}
/** CPU submission time is not GPU time. Skipped preview timeline frames provide
 * an independent congestion signal; a single stall is not enough to downshift. */
export function adaptiveStep(state:AdaptiveState,ms:number,fps:number,now:number,skippedFrames=0,limit:AdaptiveQuality='Full'):AdaptiveState{
 if(!Number.isFinite(ms)||ms<0||!Number.isFinite(now)||!Number.isFinite(fps)||fps<=0)return state;
 const budget=1000/Math.max(1,Math.min(120,fps));
 const sample=Math.min(500,Math.max(ms,Number.isFinite(skippedFrames)&&skippedFrames>0?budget*1.5:0));
 const ema=state.ema?state.ema*.9+sample*.1:sample;
 const slow=ema>budget*.95?Math.min(120,state.slow+1):0,fast=ema<budget*.38?Math.min(120,state.fast+1):0;
 let quality=capAdaptiveQuality(state.quality,limit),lastChange=state.lastChange;
 if(quality!==state.quality)lastChange=now;
 else if(now-lastChange>=3000){
  if(slow>=12&&quality!=='Draft'){quality=quality==='Full'?'Half':'Draft';lastChange=now}
  else if(fast>=120&&quality!==limit&&quality!=='Full'){quality=capAdaptiveQuality(quality==='Draft'?'Half':'Full',limit);lastChange=now}
 }
 return {quality,ema,slow:quality===state.quality?slow:0,fast:quality===state.quality?fast:0,lastChange};
}

/** Count timeline progression, not incidental React/media-ready redraws. */
export function isNewAdaptiveFrame(previous:number|null,current:number):boolean{
 return Number.isFinite(current)&&current!==previous;
}
