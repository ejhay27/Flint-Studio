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
export function keepDecodedMedia(kind:string,start:number,duration:number,frame:number,fps:number,active:boolean){
 if(kind==='audio'||active)return true;
 const margin=Math.max(1,fps*2);
 return frame>=start-margin&&frame<start+duration+margin;
}

/** Cap intermediate composition targets as well as the visible canvas. */
export function previewCompositionScale(width:number,height:number,quality:string,mobile:boolean,exporting:boolean){
 if(exporting)return 1;
 const base=quality==='Draft'?.5:quality==='Half'?.75:1;
 if(!mobile||quality==='Full')return base;
 const cap=quality==='Draft'?960:1280;
 return Math.max(.25,Math.min(base,cap/Math.max(1,width,height)));
}

export type AdaptiveQuality='Full'|'Half'|'Draft';
export type AdaptiveState={quality:AdaptiveQuality;ema:number;slow:number;fast:number;lastChange:number};
export function initialAdaptive(mobile:boolean):AdaptiveState{return {quality:mobile?'Half':'Full',ema:0,slow:0,fast:0,lastChange:-Infinity}}
/** Hysteresis avoids reallocating targets on individual slow frames. */
export function adaptiveStep(state:AdaptiveState,ms:number,fps:number,now:number):AdaptiveState{
 if(!Number.isFinite(ms)||ms<0||!Number.isFinite(now))return state;
 const budget=1000/Math.max(1,Math.min(120,fps)),ema=state.ema?state.ema*.9+Math.min(ms,500)*.1:ms;
 const slow=ema>budget*.95?state.slow+1:0,fast=ema<budget*.38?state.fast+1:0;
 let quality=state.quality,lastChange=state.lastChange;
 if(now-lastChange>=3000){if(slow>=12&&quality!=='Draft'){quality=quality==='Full'?'Half':'Draft';lastChange=now}else if(fast>=120&&quality!=='Full'){quality=quality==='Draft'?'Half':'Full';lastChange=now}}
 return {quality,ema,slow:quality===state.quality?slow:0,fast:quality===state.quality?fast:0,lastChange};
}
