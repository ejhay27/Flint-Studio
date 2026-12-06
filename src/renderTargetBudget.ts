/** Logical compositor attachments, not a measurement of driver or decoder RAM. */
export const MiB=1024*1024;
export type TargetNeeds={matte:boolean;effects:boolean;motion:boolean;temporal:boolean;depth:number};
export function targetBudget(mobile:boolean,offscreen:boolean){return (mobile?(offscreen?192:64):(offscreen?512:192))*MiB}
export function estimateTargetBytes(w:number,h:number,needs:TargetNeeds){
 const pixels=w*h;
 // Two accumulation RGBA targets, one color+depth layer, one normalization target.
 const base=pixels*(20+(needs.effects?4:0)+(needs.matte?8:0)+8*needs.depth);
 const motion=needs.motion?4*Math.min(pixels,2073600):0;
 return base+motion;
}
export function planTargetSize(width:number,height:number,requestedScale:number,maxTexture:number,budget:number,needs:TargetNeeds,reserve:number,offscreen:boolean){
 if(![width,height,requestedScale,maxTexture,budget,reserve].every(Number.isFinite)||width<2||height<2||requestedScale<=0||maxTexture<2||budget<=reserve||needs.depth<0||needs.depth>3)return null;
 const cap=Math.min(4096,maxTexture);
 if(offscreen&&(width>cap||height>cap))return null;
 let scale=offscreen?1:Math.min(1,requestedScale,cap/Math.max(width,height));
 const at=(s:number)=>{const w=Math.max(2,Math.round(width*s)),h=Math.max(2,Math.round(height*s));return {width:w,height:h,scale:s,bytes:estimateTargetBytes(w,h,needs)}};
 let plan=at(scale),available=budget-reserve;
 if(plan.bytes<=available)return plan;
 if(offscreen)return null;
 // Monotonic dimension estimate; choose the largest fitting preview.
 let lo=0,hi=scale;
 for(let i=0;i<28;i++){const mid=(lo+hi)/2;if(at(mid).bytes<=available)lo=mid;else hi=mid;}
 plan=at(lo);return plan.bytes<=available?plan:null;
}
