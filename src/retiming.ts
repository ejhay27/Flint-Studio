/** Source-frame clock for video-only retiming. Rates are source frames per
 * composition frame. The curve is integrated analytically, not accumulated. */
export type SpeedPoint={frame:number;rate:number};
export type SpeedRamp={from:number;to:number;span:number;offset:number;points?:SpeedPoint[]};
const finite=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function normalizeSpeedRamp(value:unknown):SpeedRamp|undefined{
 if(!value||typeof value!=='object')return;
 const r=value as Partial<SpeedRamp>;
 const span=Math.max(1,Math.min(1e8,finite(r.span,1))),offset=Math.max(0,finite(r.offset,0));
 const from=clamp(finite(r.from,1),0,8),to=clamp(finite(r.to,1),0,8);
 const points=new Map<number,number>();
 if(Array.isArray(r.points))for(const p of r.points.slice(0,62)){if(p&&Number.isFinite(p.frame)&&Number.isFinite(p.rate)&&p.frame>0&&p.frame<span)points.set(p.frame,clamp(p.rate,0,8))}
 return {from,to,span,offset,...(points.size?{points:[...points].sort((a,b)=>a[0]-b[0]).map(([frame,rate])=>({frame,rate}))}:{})};
}
export function speedPoints(r:SpeedRamp):SpeedPoint[]{return [{frame:0,rate:r.from},...(r.points||[]),{frame:r.span,rate:r.to}]}
export function speedAt(frame:number,r:SpeedRamp){const p=speedPoints(r);if(frame<=0)return r.from;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(frame<=b.frame)return a.rate+(b.rate-a.rate)*(frame-a.frame)/(b.frame-a.frame)}return r.to}
/** Integral from the original ramp origin. After the ramp, hold the end rate. */
export function rampDistance(frame:number,r:SpeedRamp){
 const t=Math.max(0,frame),p=speedPoints(r);let sum=0;
 for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],u=clamp(t-a.frame,0,b.frame-a.frame);sum+=a.rate*u+(b.rate-a.rate)*u*u/(2*(b.frame-a.frame));if(t<=b.frame)return sum}
 return sum+Math.max(0,t-r.span)*r.to;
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

/** Rebase the visible clip to an editable curve after trim/split, preserving its rate at both boundaries. */
export function visibleSpeedRamp(ramp:SpeedRamp,duration:number):SpeedRamp{
 const r=normalizeSpeedRamp(ramp)!;const span=Math.max(1,duration),start=r.offset,end=start+span;
 return {from:speedAt(start,r),to:speedAt(end,r),span,offset:0,points:speedPoints(r).filter(p=>p.frame>start&&p.frame<end).map(p=>({frame:p.frame-start,rate:p.rate}))};
}
