import {EFFECTS,type EffectInstance} from './effects';
import {blurTapCount} from './advancedBlurEffects';
const byId=new Map(EFFECTS.map(e=>[e.id,e.shader]));
/** Approximate texture reads per output pixel, not GPU time or a performance benchmark. */
export function fxSampleCost(shader:number,scale=1,offscreen=false):number{
 if(shader>=115&&shader<=122)return 1+blurTapCount(offscreen,scale);
 if(shader===124)return 17;
 if(shader===123||shader===125)return 9;
 if(shader===126)return 5;
 if(shader===149||shader===150)return 13;
 if(shader>=108&&shader<=114)return 2;
 if(shader>=86&&shader<=89)return 3; // current, history, plus copy; history copy is lower resolution
 if(shader===105)return 18;
 if(shader>=98&&shader<=107&&![101,102,106].includes(shader))return 10;
 if(shader===1||shader===2||shader===3)return 10;
 if(shader===4)return 4;
 if(shader===142)return 2;
 return 2; // broad legacy estimate; does not capture ALU-heavy procedural work
}
export function fxComplexity(shader:number):number{
 if(shader===138)return 24;
 if(shader===124||shader===137||shader===131)return 18;
 if(shader>=115&&shader<=122)return 15;
 if(shader===133||shader===135||shader===136)return 12;
 if(shader>=86&&shader<=89)return 10;
 if(shader===149||shader===150||shader===105)return 10;
 return 3;
}
export type FxEstimate={count:number;samples:number;complexity:number;level:'light'|'moderate'|'heavy';truncated:number};
export function estimateFxStack(stack:EffectInstance[],scale=1,offscreen=false):FxEstimate{
 const enabled=stack.filter(e=>e.enabled&&byId.has(e.type)),active=enabled.slice(0,16);
 const samples=active.reduce((n,e)=>n+fxSampleCost(byId.get(e.type)!,scale,offscreen),0);
 const complexity=active.reduce((n,e)=>n+fxComplexity(byId.get(e.type)!),0);
 return {count:active.length,samples,complexity,level:samples>=80||complexity>=75?'heavy':samples>=30||complexity>=25?'moderate':'light',truncated:enabled.length-active.length};
}
export type FxPassProfile={shader:number;calls:number;passes:number;skipped:number;cpuMs:number;estimatedReads:number};
export class FxProfiler{
 private rows=new Map<number,FxPassProfile>();
 begin(){this.rows.clear()}
 record(shader:number,passes:number,ms:number,width:number,height:number,scale:number,offscreen:boolean){
  let r=this.rows.get(shader);if(!r){r={shader,calls:0,passes:0,skipped:0,cpuMs:0,estimatedReads:0};this.rows.set(shader,r)}
  r.calls++;r.passes+=passes;r.skipped+=passes===0?1:0;r.cpuMs+=Number.isFinite(ms)?Math.max(0,ms):0;
  if(passes>0)r.estimatedReads+=width*height*fxSampleCost(shader,scale,offscreen);
 }
 snapshot(){return [...this.rows.values()].map(r=>({...r})).sort((a,b)=>b.cpuMs-a.cpuMs||b.estimatedReads-a.estimatedReads)}
}
