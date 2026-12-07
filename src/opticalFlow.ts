/** Bounded, bidirectional block-flow interpolation. Motion is estimated on
 * downsampled luma, then used to warp the original image. No learned weights. */
export type Raster={width:number;height:number;data:Uint8ClampedArray};
export type FlowQuality='fast'|'balanced'|'high';
export type FlowField={cols:number;rows:number;step:number;width:number;height:number;dx:Float32Array;dy:Float32Array;confidence:Float32Array};
export const FLOW_LIMITS={fast:{size:160,step:12,search:8},balanced:{size:240,step:10,search:12},high:{size:320,step:8,search:16}} as const;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
type Gray={w:number;h:number;data:Float32Array};
function gray(img:Raster,limit:number):Gray{
 const scale=Math.min(1,limit/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale)),data=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sx=Math.min(img.width-1,Math.floor((x+.5)*img.width/w)),sy=Math.min(img.height-1,Math.floor((y+.5)*img.height/h)),i=(sy*img.width+sx)*4;data[y*w+x]=.2126*img.data[i]+.7152*img.data[i+1]+.0722*img.data[i+2]}
 return {w,h,data};
}
function blockCost(a:Gray,b:Gray,x:number,y:number,dx:number,dy:number,r:number){
 let sum=0,n=0;
 for(let j=-r;j<=r;j+=2)for(let i=-r;i<=r;i+=2){
 const sx=x+i,sy=y+j,tx=sx+dx,ty=sy+dy;if(sx<0||sy<0||sx>=a.w||sy>=a.h||tx<0||ty<0||tx>=b.w||ty>=b.h)continue;
 sum+=Math.abs(a.data[sy*a.w+sx]-b.data[ty*b.w+tx]);n++;
 }
 return n>=Math.max(4,Math.floor((r+1)*(r+1)*.4))?sum/n:Infinity;
}
function estimate(a:Gray,b:Gray,step:number,search:number):FlowField{
 const cols=Math.max(1,Math.ceil(a.w/step)),rows=Math.max(1,Math.ceil(a.h/step)),n=cols*rows,dx=new Float32Array(n),dy=new Float32Array(n),confidence=new Float32Array(n),r=4;
 for(let gy=0;gy<rows;gy++)for(let gx=0;gx<cols;gx++){
 const i=gy*cols+gx,x=Math.min(a.w-1,gx*step+Math.floor(step/2)),y=Math.min(a.h-1,gy*step+Math.floor(step/2));
 let best=blockCost(a,b,x,y,0,0,r),bx=0,by=0;
 const tryAt=(xx:number,yy:number)=>{if(Math.abs(xx)>search||Math.abs(yy)>search)return;const v=blockCost(a,b,x,y,xx,yy,r)+.035*Math.hypot(xx,yy);if(v<best){best=v;bx=xx;by=yy}};
 for(let yy=-search;yy<=search;yy+=2)for(let xx=-search;xx<=search;xx+=2)tryAt(xx,yy);
 const cx=bx,cy=by;for(let yy=cy-1;yy<=cy+1;yy++)for(let xx=cx-1;xx<=cx+1;xx++)tryAt(xx,yy);
 let lo=255,hi=0;for(let yy=-r;yy<=r;yy+=2)for(let xx=-r;xx<=r;xx+=2){const v=a.data[clamp(y+yy,0,a.h-1)*a.w+clamp(x+xx,0,a.w-1)];lo=Math.min(lo,v);hi=Math.max(hi,v)}
 dx[i]=bx;dy[i]=by;confidence[i]=Number.isFinite(best)?clamp(1-best/38,0,1)*clamp((hi-lo)/22,0,1):0;
 }
 return {cols,rows,step,width:a.w,height:a.h,dx,dy,confidence};
}
export function flowAt(f:FlowField,x:number,y:number){
 const gx=clamp((x-Math.floor(f.step/2))/f.step,0,f.cols-1),gy=clamp((y-Math.floor(f.step/2))/f.step,0,f.rows-1),ix=Math.floor(gx),iy=Math.floor(gy),jx=Math.min(ix+1,f.cols-1),jy=Math.min(iy+1,f.rows-1),u=gx-ix,v=gy-iy;
 const ids=[iy*f.cols+ix,iy*f.cols+jx,jy*f.cols+ix,jy*f.cols+jx],weights=[(1-u)*(1-v),u*(1-v),(1-u)*v,u*v];let dx=0,dy=0,c=0,total=0;
 for(let k=0;k<4;k++){const w=weights[k]*f.confidence[ids[k]];dx+=f.dx[ids[k]]*w;dy+=f.dy[ids[k]]*w;total+=w;c+=weights[k]*f.confidence[ids[k]]}
 return {dx:total>1e-6?dx/total:0,dy:total>1e-6?dy/total:0,confidence:c};
}
function checkConsistency(a:FlowField,b:FlowField){
 const conf=new Float32Array(a.confidence);
 for(let y=0;y<a.rows;y++)for(let x=0;x<a.cols;x++){const i=y*a.cols+x,px=Math.min(a.width-1,x*a.step+Math.floor(a.step/2)),py=Math.min(a.height-1,y*a.step+Math.floor(a.step/2)),q=flowAt(b,px+a.dx[i],py+a.dy[i]);const err=Math.hypot(a.dx[i]+q.dx,a.dy[i]+q.dy);conf[i]*=q.confidence*clamp(1-err/4,0,1)}
 return conf;
}
export function estimateBidirectionalFlow(a:Raster,b:Raster,quality:FlowQuality='balanced'){
 if(a.width!==b.width||a.height!==b.height||a.width<1||a.height<1||a.data.length!==a.width*a.height*4||b.data.length!==a.data.length)throw Error('Invalid interpolation frame dimensions.');
 const q=FLOW_LIMITS[quality]||FLOW_LIMITS.balanced,ga=gray(a,q.size),gb=gray(b,q.size);
 // Global luma histogram distance detects hard changes without treating ordinary camera motion as cuts.
 const ha=new Float32Array(16),hb=new Float32Array(16);let difference=0;
 for(let i=0;i<ga.data.length;i++){ha[Math.min(15,ga.data[i]>>4)]++;hb[Math.min(15,gb.data[i]>>4)]++;difference+=Math.abs(ga.data[i]-gb.data[i])}
 const histogram=ha.reduce((s,v,i)=>s+Math.abs(v-hb[i]),0)/(2*ga.data.length),mean=difference/ga.data.length;
 const forward=estimate(ga,gb,q.step,q.search),backward=estimate(gb,ga,q.step,q.search),fa=checkConsistency(forward,backward),fb=checkConsistency(backward,forward);
 forward.confidence=fa;backward.confidence=fb;
 const confidence=(fa.reduce((s,v)=>s+v,0)+fb.reduce((s,v)=>s+v,0))/Math.max(1,fa.length+fb.length);
 return {forward,backward,cut:histogram>.55&&mean>48||mean>80&&confidence<.12,confidence};
}
type FlowPair=ReturnType<typeof estimateBidirectionalFlow>;
function sample(img:Raster,x:number,y:number,out:Float64Array){
 x=clamp(x,0,img.width-1);y=clamp(y,0,img.height-1);const ix=Math.floor(x),iy=Math.floor(y),jx=Math.min(ix+1,img.width-1),jy=Math.min(iy+1,img.height-1),u=x-ix,v=y-iy;
 const a=(iy*img.width+ix)*4,b=(iy*img.width+jx)*4,c=(jy*img.width+ix)*4,d=(jy*img.width+jx)*4;
 for(let k=0;k<4;k++)out[k]=(img.data[a+k]*(1-u)+img.data[b+k]*u)*(1-v)+(img.data[c+k]*(1-u)+img.data[d+k]*u)*v;
}
/** Inverse-warp both frames. Unreliable motion fades to nearest-frame sampling
 * rather than cross-dissolving two mismatched moving objects. */
export function interpolateFlow(a:Raster,b:Raster,t:number,flow:FlowPair):Raster{
 if(a.width!==b.width||a.height!==b.height||a.data.length!==b.data.length)throw Error('Frame size mismatch.');
 t=clamp(t,0,1);const nearest=t<.5?a:b;if(t===0||t===1||flow.cut)return {width:a.width,height:a.height,data:new Uint8ClampedArray(nearest.data)};
 const w=a.width,h=a.height,out=new Uint8ClampedArray(a.data.length),sx=flow.forward.width/w,sy=flow.forward.height/h,pa=new Float64Array(4),pb=new Float64Array(4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;
 let f=flowAt(flow.forward,x*sx,y*sy),r=flowAt(flow.backward,x*sx,y*sy);
 // One inverse-warp refinement improves translated edges without iterative full-frame solves.
 f=flowAt(flow.forward,x*sx-f.dx*t,y*sy-f.dy*t);r=flowAt(flow.backward,x*sx-r.dx*(1-t),y*sy-r.dy*(1-t));
 const reliable=clamp(Math.min(f.confidence,r.confidence)*2.5,0,1),motion=Math.hypot(f.dx,f.dy)+Math.hypot(r.dx,r.dy);
 if(reliable<.03||motion<.05){for(let k=0;k<4;k++)out[i+k]=motion<.05?Math.round(a.data[i+k]*(1-t)+b.data[i+k]*t):nearest.data[i+k];continue}
 sample(a,x-f.dx*t/sx,y-f.dy*t/sy,pa);sample(b,x-r.dx*(1-t)/sx,y-r.dy*(1-t)/sy,pb);
 const wa=(1-t)*f.confidence,wb=t*r.confidence,weight=wa+wb;
 for(let k=0;k<4;k++)out[i+k]=reliable*(pa[k]*wa+pb[k]*wb)/Math.max(weight,1e-6)+(1-reliable)*nearest.data[i+k];
 }
 return {width:w,height:h,data:out};
}
/** Bounded render: 720p working surface, upscale at output; callers release buffers. */
export function interpolateVideoCanvases(a:HTMLCanvasElement,b:CanvasImageSource,t:number,quality:FlowQuality):boolean{
 const scale=Math.min(1,1280/Math.max(a.width,a.height),Math.sqrt(921600/(a.width*a.height))),w=Math.max(1,Math.round(a.width*scale)),h=Math.max(1,Math.round(a.height*scale));
 const ca=document.createElement('canvas'),cb=document.createElement('canvas');ca.width=cb.width=w;ca.height=cb.height=h;
 try{const x=ca.getContext('2d',{willReadFrequently:true}),y=cb.getContext('2d',{willReadFrequently:true}),out=a.getContext('2d');if(!x||!y||!out)return false;
 x.drawImage(a,0,0,w,h);y.drawImage(b,0,0,w,h);const fa=x.getImageData(0,0,w,h),fb=y.getImageData(0,0,w,h),flow=estimateBidirectionalFlow(fa,fb,quality);
 if(flow.cut){if(t>=.5){out.clearRect(0,0,a.width,a.height);out.drawImage(b,0,0,a.width,a.height)}return true}
 if(flow.confidence<.035){if(t>=.5){out.clearRect(0,0,a.width,a.height);out.drawImage(b,0,0,a.width,a.height)}return true}
 const result=interpolateFlow(fa,fb,t,flow),img=x.createImageData(w,h);img.data.set(result.data);x.putImageData(img,0,0);out.clearRect(0,0,a.width,a.height);out.drawImage(ca,0,0,a.width,a.height);return true;
 }catch{return false}finally{ca.width=ca.height=cb.width=cb.height=1}
}
