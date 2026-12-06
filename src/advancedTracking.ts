import {nccSearch,solveSimilarity,smoothCurve,type Gray} from './cv';
import type {CornerPin} from './masking';
type Pt={x:number;y:number};
type Sample={nx:number;ny:number;confidence:number;recovered?:boolean};
export type TrackingFrame={frame:number;points:Sample[]};
export type FeatureState={point:Pt;gray:Gray;misses:number};
export const MAX_TRACK_FRAMES=1200;
export function trackFeature(state:FeatureState,next:Gray,half=8,search=16){
 const p=state.point,range=Math.min(36,search+state.misses*4);
 const f=nccSearch(state.gray,next,p.x,p.y,half,range),b=f.score>=.6?nccSearch(next,state.gray,f.x,f.y,half,range):null;
 const error=b?Math.hypot(b.x-p.x,b.y-p.y):Infinity,ok=!!b&&b.score>=.6&&error<=2.5;
 if(!ok)return {state:{...state,misses:Math.min(8,state.misses+1)},sample:{...p,confidence:Math.min(.49,Math.max(0,(f.score+1)/2)),recovered:true}};
 const point={x:f.x,y:f.y};return {state:{point,gray:next,misses:0},sample:{...point,confidence:Math.max(0,Math.min(1,(Math.min(f.score,b!.score)+1)/2*(1-error/12))),recovered:false}};
}
function pairs(a:TrackingFrame,b:TrackingFrame,w:number,h:number,min=.75){
 return a.points.flatMap((p,i)=>{const q=b.points[i];return q&&!p.recovered&&!q.recovered&&p.confidence>=min&&q.confidence>=min&&[p.nx,p.ny,q.nx,q.ny].every(Number.isFinite)?[{a:{x:p.nx*w,y:p.ny*h},b:{x:q.nx*w,y:q.ny*h}}]:[]});
}
export function robustTrackPose(a:TrackingFrame,b:TrackingFrame,w:number,h:number,min=.75){
 const all=pairs(a,b,w,h,min);if(!all.length)return undefined;
 const fit=(p:typeof all)=>solveSimilarity(p.map(q=>q.a),p.map(q=>q.b));
 // Two-point hypotheses, scored on all observations. Single-point fallback is translation only.
 let best=all;
 if(all.length>=3){let score=-1,error=Infinity;
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
 const p=[all[i],all[j]],dist=Math.hypot(p[0].a.x-p[1].a.x,p[0].a.y-p[1].a.y);if(dist<2)continue;
 const s=fit(p);if(s.scale<.1||s.scale>10)continue;
 const ca={x:(p[0].a.x+p[1].a.x)/2,y:(p[0].a.y+p[1].a.y)/2},cb={x:ca.x+s.dx,y:ca.y+s.dy},co=Math.cos(s.rotation)*s.scale,si=Math.sin(s.rotation)*s.scale;
 const residual=(q:typeof all[number])=>Math.hypot((q.a.x-ca.x)*co-(q.a.y-ca.y)*si+cb.x-q.b.x,(q.a.x-ca.x)*si+(q.a.y-ca.y)*co+cb.y-q.b.y);
 const good=all.filter(q=>residual(q)<=Math.max(3,Math.min(w,h)*.006)),e=good.reduce((sum,q)=>sum+residual(q),0);
 if(good.length>score||good.length===score&&e<error){score=good.length;error=e;best=good}
 }}
 if(!best.length)return undefined;const s=fit(best);if(!Number.isFinite(s.scale)||s.scale<.1||s.scale>10)return undefined;
 return {...s,inliers:best.length};
}
/** Four corresponding points solve eight projective coefficients in normalized coordinates. */
export function fitHomography(from:Pt[],to:Pt[]):number[]|undefined{
 if(from.length!==4||to.length!==4||[...from,...to].some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return undefined;
 const rows:number[][]=[];for(let i=0;i<4;i++){const {x,y}=from[i],{x:u,y:v}=to[i];rows.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v])}
 for(let k=0;k<8;k++){let pivot=k;for(let j=k+1;j<8;j++)if(Math.abs(rows[j][k])>Math.abs(rows[pivot][k]))pivot=j;
 if(Math.abs(rows[pivot][k])<1e-9)return undefined;[rows[k],rows[pivot]]=[rows[pivot],rows[k]];const d=rows[k][k];for(let j=k;j<9;j++)rows[k][j]/=d;
 for(let i=0;i<8;i++)if(i!==k){const f=rows[i][k];for(let j=k;j<9;j++)rows[i][j]-=f*rows[k][j]}}
 const h=rows.map(r=>r[8]);return h.every(Number.isFinite)?[...h,1]:undefined;
}
export function projectPoint(h:number[],p:Pt):Pt|undefined{
 const d=h[6]*p.x+h[7]*p.y+h[8];if(!Number.isFinite(d)||Math.abs(d)<1e-6)return undefined;
 const x=(h[0]*p.x+h[1]*p.y+h[2])/d,y=(h[3]*p.x+h[4]*p.y+h[5])/d;return Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<10&&Math.abs(y)<10?{x,y}:undefined;
}
function convex(p:Pt[]){const a=p.map((q,i)=>{const r=p[(i+1)%4],s=p[(i+2)%4];return (r.x-q.x)*(s.y-r.y)-(r.y-q.y)*(s.x-r.x)});return a.every(v=>v>1e-7)||a.every(v=>v< -1e-7)}
export function bakePerspective(frames:TrackingFrame[],reference:number,w:number,h:number,base:CornerPin,min=.75):CornerPin{
 const ordered=frames.slice().sort((a,b)=>a.frame-b.frame),ref=ordered.find(f=>f.frame===reference);if(!ref||ref.points.length!==4)throw Error('Choose a reference frame with four planar features.');
 const names=['tl','tr','br','bl'] as const,quad=names.map(k=>({x:base[k].x/w,y:base[k].y/h}));if(!convex(quad))throw Error('The initial corner pin must be convex.');
 const keys:NonNullable<CornerPin['keys']>=[];for(const f of ordered.slice(0,MAX_TRACK_FRAMES)){
 const p=pairs(ref,f,1,1,min);if(p.length!==4)continue;const matrix=fitHomography(p.map(q=>q.a),p.map(q=>q.b));if(!matrix)continue;
 const mapped=quad.map(q=>projectPoint(matrix,q));if(mapped.some(q=>!q)||!convex(mapped as Pt[]))continue;
 const [tl,tr,br,bl]=(mapped as Pt[]).map(q=>({x:q.x*w,y:q.y*h}));keys.push({frame:f.frame,tl,tr,br,bl});
 }
 if(keys.length<2)throw Error('Not enough reliable, non-degenerate planar frames.');
 return {...base,enabled:true,keys};
}
export function stabilizationFromTrack(frames:TrackingFrame[],w:number,h:number,radius=6){
 const ordered=frames.slice().sort((a,b)=>a.frame-b.frame),ref=ordered[0];if(!ref)return [];
 const poses=ordered.slice(0,MAX_TRACK_FRAMES).flatMap(f=>{const s=robustTrackPose(ref,f,w,h);return s&&s.inliers>=2?[{frame:f.frame,...s}]:[]});
 if(poses.length<2)return [];
 const angles=poses.map(p=>p.rotation);for(let i=1;i<angles.length;i++){while(angles[i]-angles[i-1]>Math.PI)angles[i]-=2*Math.PI;while(angles[i]-angles[i-1]<-Math.PI)angles[i]+=2*Math.PI}
 const r=Math.max(1,Math.min(30,Math.round(radius))),sx=smoothCurve(poses.map(p=>p.dx),r),sy=smoothCurve(poses.map(p=>p.dy),r),sr=smoothCurve(angles,r),ss=smoothCurve(poses.map(p=>Math.log(p.scale)),r);
 return poses.map((p,i)=>({frame:p.frame,dx:sx[i]-p.dx,dy:sy[i]-p.dy,rotation:sr[i]-angles[i],scale:Math.exp(ss[i]-Math.log(p.scale))}));
}
