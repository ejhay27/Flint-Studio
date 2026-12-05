import {maskPathAt,type Mask,type MaskPoint,type MaskPathKey} from './masking';
import {solveSimilarity} from './cv';
export type RotoFrame={frame:number;points:{nx:number;ny:number;confidence:number;recovered?:boolean}[]};
export const MAX_ROTO_KEYS=600;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
/** Use an absolute transform from the latest manual correction, avoiding incremental drift. */
export function propagateRoto(mask:Mask,frames:RotoFrame[],frame:number,direction:1|-1,width:number,height:number,confidence=.8){
 if(mask.locked||mask.brush)throw Error('Select an unlocked vector mask.');
 if(mask.trackKeys?.length&&mask.trackingEnabled!==false)throw Error('Disable mask tracking attachment before propagating to avoid double motion.');
 const path=maskPathAt(mask,frame);if(path.points.length<3)throw Error('Draw a closed subject outline first.');
 const ordered=[...new Map(frames.filter(f=>Number.isSafeInteger(f.frame)).map(f=>[f.frame,f])).values()].sort((a,b)=>a.frame-b.frame);
 const start=ordered.findIndex(f=>f.frame===frame);if(start<0)throw Error('Move to a tracked frame first.');
 const keys=new Map<number,MaskPathKey>(mask.keys.map(k=>[k.frame,k]));
 const seed={frame,points:path.points.map(p=>({...p})),closed:path.closed,generated:false};keys.set(frame,seed);
 let ref=ordered[start],anchor=seed,added=0,stoppedAt:number|undefined;
 for(let i=start+direction;i>=0&&i<ordered.length;i+=direction){
  const f=ordered[i],manual=keys.get(f.frame);if(manual&&!manual.generated){ref=f;anchor={frame:f.frame,points:manual.points,closed:manual.closed??mask.closed,generated:false};continue}
  if(added>=MAX_ROTO_KEYS||keys.size>=MAX_ROTO_KEYS&&!keys.has(f.frame)){stoppedAt=f.frame;break}
  const pairs=ref.points.flatMap((p,j)=>{const q=f.points[j];return q&&!p.recovered&&!q.recovered&&p.confidence>=confidence&&q.confidence>=confidence&&[p.nx,p.ny,q.nx,q.ny].every(Number.isFinite)?[[{x:p.nx*width,y:p.ny*height},{x:q.nx*width,y:q.ny*height}]]:[]});
  if(pairs.length<Math.max(1,Math.ceil(ref.points.length/2))){stoppedAt=f.frame;break}
  const a=pairs.map(p=>p[0]),b=pairs.map(p=>p[1]),sim=solveSimilarity(a,b);
  if(!Number.isFinite(sim.scale)||sim.scale<.1||sim.scale>10||sim.confidence<.35){stoppedAt=f.frame;break}
  const mean=(pts:{x:number;y:number}[])=>({x:pts.reduce((s,p)=>s+p.x,0)/pts.length,y:pts.reduce((s,p)=>s+p.y,0)/pts.length});
  const src=mean(a),dst=mean(b),cos=Math.cos(sim.rotation)*sim.scale,sin=Math.sin(sim.rotation)*sim.scale;
  const vector=(x:number,y:number)=>({x:x*cos-y*sin,y:x*sin+y*cos});
  const points=anchor.points.map((p:MaskPoint)=>{const q=vector(p.x-src.x,p.y-src.y),hi=vector(p.ix,p.iy),ho=vector(p.ox,p.oy);return {x:q.x+dst.x,y:q.y+dst.y,ix:hi.x,iy:hi.y,ox:ho.x,oy:ho.y}});
  keys.set(f.frame,{frame:f.frame,points,closed:anchor.closed,generated:true});added++;
 }
 return {keys:[...keys.values()].sort((a,b)=>a.frame-b.frame),added,stoppedAt};
}
/** Local color-line alpha estimation limited to the uncertain boundary band.
 * Known foreground/background cores remain untouched. Not a learned hair model.
 */
export function refineRotoAlpha(img:{width:number;height:number;data:Uint8ClampedArray},rgba:Uint8ClampedArray,radius:number,strength=1):Uint8ClampedArray{
 const {width:w,height:h,data}=img,out=new Uint8ClampedArray(rgba),r=Math.round(clamp(radius,0,6)),mix=clamp(strength,0,1);
 if(!r||!mix||w*h>500000||rgba.length!==w*h*4||data.length!==rgba.length)return out;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,a=rgba[i+3];let lo=a,hi=a;
  // Cheap 8-direction boundary detection avoids neighborhood work in flat interiors.
  for(const [dx,dy] of [[-r,0],[r,0],[0,-r],[0,r],[-r,-r],[r,-r],[-r,r],[r,r]]){const q=rgba[(clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1))*4+3];lo=Math.min(lo,q);hi=Math.max(hi,q)}
  if(hi-lo<40&&!(a>20&&a<235))continue;
  let fw=0,bw=0,fr=0,fg=0,fb=0,br=0,bg=0,bb=0;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(dx===0&&dy===0)continue;const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=(yy*w+xx)*4,v=rgba[j+3],weight=1/(1+dx*dx+dy*dy);if(v>=220){fw+=weight;fr+=data[j]*weight;fg+=data[j+1]*weight;fb+=data[j+2]*weight}else if(v<=25){bw+=weight;br+=data[j]*weight;bg+=data[j+1]*weight;bb+=data[j+2]*weight}}
  if(!fw||!bw)continue;fr/=fw;fg/=fw;fb/=fw;br/=bw;bg/=bw;bb/=bw;
  const dr=fr-br,dg=fg-bg,db=fb-bb,den=dr*dr+dg*dg+db*db;
  if(den<225)continue;const alpha=clamp(((data[i]-br)*dr+(data[i+1]-bg)*dg+(data[i+2]-bb)*db)/den,0,1);
  const predicted=[br+alpha*dr,bg+alpha*dg,bb+alpha*db],residual=Math.hypot(data[i]-predicted[0],data[i+1]-predicted[1],data[i+2]-predicted[2]),reliability=clamp(1-residual/90,0,1)*mix;
  out[i+3]=a+(alpha*255-a)*reliability;
 }
 return out;
}
