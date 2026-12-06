import {normalizeTimeRemap,remapSource,type TimeRemap} from './timeRemap';
/** Source-frame clock. Cubic speed curves are integrated exactly, not sampled
 * or accumulated; the same functions are used by the graph and renderer. */
export type SpeedPoint={frame:number;rate:number};
export type SpeedControls={c1:number;c2:number};
export type SpeedRamp={from:number;to:number;span:number;offset:number;points?:SpeedPoint[];interpolation?:'linear'|'smooth';controls?:SpeedControls[];remap?:TimeRemap};
const finite=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function normalizeSpeedRamp(value:unknown):SpeedRamp|undefined{
 if(!value||typeof value!=='object')return;
 const r=value as Partial<SpeedRamp>;
 const span=Math.max(1,Math.min(1e8,finite(r.span,1))),offset=Math.max(0,finite(r.offset,0));
 const from=clamp(finite(r.from,1),0,8),to=clamp(finite(r.to,1),0,8);
 const points=new Map<number,number>();
 if(Array.isArray(r.points))for(const p of r.points.slice(0,126)){if(p&&Number.isFinite(p.frame)&&Number.isFinite(p.rate)&&p.frame>0&&p.frame<span)points.set(p.frame,clamp(p.rate,0,8))}
 const sorted=[...points].sort((a,b)=>a[0]-b[0]).map(([frame,rate])=>({frame,rate}));
 const smooth=r.interpolation==='smooth';
 const ordered=(r.points??[]).length===sorted.length&&sorted.every((p,i)=>p.frame===r.points?.[i]?.frame);
 const controls=smooth&&ordered&&Array.isArray(r.controls)&&r.controls.length===sorted.length+1&&r.controls.every(c=>c&&Number.isFinite(c.c1)&&Number.isFinite(c.c2))?r.controls.map(c=>({c1:clamp(c.c1,0,8),c2:clamp(c.c2,0,8)})):undefined;
 return {from,to,span,offset,...(normalizeTimeRemap(r.remap)?{remap:normalizeTimeRemap(r.remap)}:{}),...(sorted.length?{points:sorted}:{}),...(smooth?{interpolation:'smooth' as const}:{}),...(controls?{controls}:{})};
}
export function speedPoints(r:SpeedRamp):SpeedPoint[]{return [{frame:0,rate:r.from},...(r.points||[]),{frame:r.span,rate:r.to}]}
function segment(r:SpeedRamp,a:SpeedPoint,b:SpeedPoint,i:number){
 const c=r.interpolation==='smooth'?(r.controls?.[i]??{c1:a.rate,c2:b.rate}):{c1:a.rate+(b.rate-a.rate)/3,c2:a.rate+2*(b.rate-a.rate)/3};
 return [a.rate,3*(c.c1-a.rate),3*(a.rate-2*c.c1+c.c2),b.rate-a.rate+3*(c.c1-c.c2)];
}
const value=(p:number[],u:number)=>((p[3]*u+p[2])*u+p[1])*u+p[0];
const slope=(p:number[],u:number)=>(3*p[3]*u+2*p[2])*u+p[1];
const integral=(p:number[],u:number)=>u*(p[0]+u*(p[1]/2+u*(p[2]/3+u*p[3]/4)));
export function speedAt(frame:number,r:SpeedRamp){const p=speedPoints(r);if(frame<=0)return r.from;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(frame<=b.frame)return clamp(value(segment(r,a,b,i-1),(frame-a.frame)/(b.frame-a.frame)),0,8)}return r.to}
export function rampDistance(frame:number,r:SpeedRamp){
 const t=Math.max(0,frame),p=speedPoints(r);let sum=0;
 for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],len=b.frame-a.frame,u=clamp((t-a.frame)/len,0,1);
  if(r.interpolation==='smooth')sum+=len*integral(segment(r,a,b,i-1),u);
  else{const elapsed=u*len;sum+=a.rate*elapsed+(b.rate-a.rate)*elapsed*elapsed/(2*len)}
  if(t<=b.frame)return sum}
 return sum+Math.max(0,t-r.span)*r.to;
}
export function videoSourceFrame(localFrame:number,inPoint=0,rate=1,ramp?:SpeedRamp){
 const r=normalizeSpeedRamp(ramp);
 if(r?.remap)return remapSource(r.remap,r.offset+localFrame);
 const offset=r?rampDistance(r.offset+localFrame,r)-rampDistance(r.offset,r):localFrame*(Number.isFinite(rate)&&rate>0?rate:1);
 return Math.max(0,inPoint+offset);
}
export function trimSpeedRamp(ramp:SpeedRamp,inPoint:number,delta:number){
 const r=normalizeSpeedRamp(ramp)!;
 return {inPoint:videoSourceFrame(delta,inPoint,1,r),speedRamp:{...r,offset:Math.max(0,r.offset+delta)}};
}
/** Restrict a cubic to [lo,hi] by matching endpoint values and derivatives.
 * This is exact subdivision, including when a trim falls inside a segment. */
function restrictedControls(r:SpeedRamp,lo:number,hi:number):SpeedControls{
 const p=speedPoints(r);
 for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(lo>=a.frame&&hi<=b.frame){
  const len=b.frame-a.frame,u=(lo-a.frame)/len,v=(hi-a.frame)/len,poly=segment(r,a,b,i-1);
  return {c1:clamp(value(poly,u)+slope(poly,u)*(v-u)/3,0,8),c2:clamp(value(poly,v)-slope(poly,v)*(v-u)/3,0,8)};
 }}
 return {c1:r.to,c2:r.to};
}
export function visibleSpeedRamp(ramp:SpeedRamp,duration:number):SpeedRamp{
 const r=normalizeSpeedRamp(ramp)!;const span=Math.max(1,duration),start=r.offset,end=start+span;
 const points=speedPoints(r).filter(p=>p.frame>start&&p.frame<end).map(p=>({frame:p.frame-start,rate:p.rate}));
 const bounds=[start,...points.map(p=>start+p.frame),end];
 return {from:speedAt(start,r),to:speedAt(end,r),span,offset:0,points,...(r.interpolation==='smooth'?{interpolation:'smooth' as const,controls:bounds.slice(1).map((b,i)=>restrictedControls(r,bounds[i],b))}:{})};
}
export function insertSpeedPoint(r:SpeedRamp,frame:number):SpeedRamp{
 const p=speedPoints(r);if(frame<=0||frame>=r.span||p.some(x=>x.frame===frame)||p.length>=64)return r;
 const points=[...(r.points||[]),{frame,rate:speedAt(frame,r)}].sort((a,b)=>a.frame-b.frame);
 const bounds=[0,...points.map(p=>p.frame),r.span];
 return {...r,points,...(r.interpolation==='smooth'?{controls:bounds.slice(1).map((b,i)=>restrictedControls(r,bounds[i],b))}:{})};
}
