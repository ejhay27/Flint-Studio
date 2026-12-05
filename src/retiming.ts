/** Source-frame clock for video-only retiming. Rates are source frames per
 * composition frame. The curve is integrated analytically, not accumulated. */
export type SpeedRamp={from:number;to:number;span:number;offset:number};
const finite=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function normalizeSpeedRamp(value:unknown):SpeedRamp|undefined{
 if(!value||typeof value!=='object')return;
 const r=value as Partial<SpeedRamp>;
 return {from:clamp(finite(r.from,1),0,8),to:clamp(finite(r.to,1),0,8),span:Math.max(1,finite(r.span,1)),offset:Math.max(0,finite(r.offset,0))};
}
/** Integral from the original ramp origin. After the ramp, hold the end rate. */
export function rampDistance(frame:number,r:SpeedRamp){
 const t=Math.max(0,frame),u=Math.min(t,r.span);
 return r.from*u+(r.to-r.from)*u*u/(2*r.span)+Math.max(0,t-r.span)*r.to;
}
export function videoSourceFrame(localFrame:number,inPoint=0,rate=1,ramp?:SpeedRamp){
 const r=normalizeSpeedRamp(ramp);
 const offset=r?rampDistance(r.offset+localFrame,r)-rampDistance(r.offset,r):localFrame*(Number.isFinite(rate)&&rate>0?rate:1);
 return Math.max(0,inPoint+offset);
}
export function trimSpeedRamp(ramp:SpeedRamp,inPoint:number,delta:number){
 const r=normalizeSpeedRamp(ramp)!;
 return {inPoint:videoSourceFrame(delta,inPoint,1,r),speedRamp:{...r,offset:Math.max(0,r.offset+delta)}};
}
