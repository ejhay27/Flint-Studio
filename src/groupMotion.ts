import {applyPresets} from './animationPresets';
import {applyDrivers,loopFrame} from './motionExpressions';
import {applyMotionPath} from './motionPath';
import type {Layer} from './workspace';
export type GroupPose=Pick<Layer,'x'|'y'|'z'|'scale'|'rotation'|'rotationX'|'rotationY'|'opacity'>;
export const ease=(t:number,mode?:string,handleIn=.3,handleOut=.7)=>{if(mode==='Ease in')return t*t;if(mode==='Ease out')return 1-(1-t)*(1-t);if(mode==='Ease in out')return t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;if(mode==='Bounce')return t<.5?(1-easeBounce(1-2*t))/2:(1+easeBounce(2*t-1))/2;if(mode==='Elastic')return t===0||t===1?t:Math.pow(2,-10*t)*Math.sin((t*10-.75)*(2*Math.PI/3))+1;if(mode==='Spring')return 1-Math.cos(t*4.5*Math.PI)*Math.exp(-5*t);if(mode==='Custom')return Math.max(-.4,Math.min(1.4,t+t*(1-t)*(handleOut-handleIn)*4));return t};const easeBounce=(x:number)=>{const n=7.5625,d=2.75;if(x<1/d)return n*x*x;if(x<2/d){x-=1.5/d;return n*x*x+.75}if(x<2.5/d){x-=2.25/d;return n*x*x+.9375}x-=2.625/d;return n*x*x+.984375};
const fields=['x','y','z','scale','rotation','rotationX','rotationY','opacity'] as const;
function sampleLocalPose(layer:Layer,frame:number):GroupPose{
 const base:GroupPose={x:layer.x,y:layer.y,z:layer.z||0,scale:layer.scale,rotation:layer.rotation||0,rotationX:layer.rotationX||0,rotationY:layer.rotationY||0,opacity:layer.opacity};
 const keys=[...layer.keys].sort((a,b)=>a.frame-b.frame);const motionFrame=frame;if(keys.length>=2)frame=loopFrame(frame,keys[0].frame,keys[keys.length-1].frame,layer.motionExpressions?.loop||'none');if(!keys.length)return applyMotionPath(base,layer.motionPath,frame,layer.start,layer.duration);
 let a=keys[0],b=keys[keys.length-1];
 if(frame<=a.frame)b=a;else if(frame>=b.frame)a=b;else for(let i=0;i<keys.length-1;i++)if(frame>=keys[i].frame&&frame<=keys[i+1].frame){a=keys[i];b=keys[i+1];break}
 const t=a===b?0:ease((frame-a.frame)/Math.max(1,b.frame-a.frame),layer.easing,layer.handleIn,layer.handleOut);
 const result={...base};for(const k of fields){const av=a[k]??base[k],bv=b[k]??base[k];result[k]=av+(bv-av)*t}return applyMotionPath(result,layer.motionPath,motionFrame,layer.start,layer.duration);
}
export function sampleLayerPose(layer:Layer,frame:number,layers:Layer[]=[],fps=30):GroupPose{
 const base=sampleLocalPose(layer,frame),drivers=layer.motionExpressions?.drivers;
 const rate=Math.max(1,fps),seconds=(frame-layer.start)/rate;
 const result=drivers?.length?applyDrivers(base,drivers,seconds,id=>{
  const target=layers.find(l=>l.id===id&&l.id!==layer.id&&l.parentId===layer.parentId&&!['audio','camera','adjustment'].includes(l.kind));
  if(!target)return undefined;const pose=sampleLocalPose(target,frame);
  return applyPresets(applyDrivers(pose,target.motionExpressions?.drivers||[],(frame-target.start)/rate,()=>undefined,true),target.animationPresets,frame,target.start,target.duration,rate);
 }):base;
 return applyPresets(result,layer.animationPresets,frame,layer.start,layer.duration,rate);
}
export function composeGroupPose<T extends GroupPose>(group:GroupPose,child:T,width:number,height:number):T{
 const a=group.rotation*Math.PI/180,s=group.scale||1,x=(child.x-width/2)*s,y=(child.y-height/2)*s;
 return {...child,x:group.x+x*Math.cos(a)-y*Math.sin(a),y:group.y+x*Math.sin(a)+y*Math.cos(a),z:(group.z||0)+(child.z||0)*s,scale:s*(child.scale||1),rotation:group.rotation+child.rotation,opacity:Math.max(0,Math.min(1,group.opacity))*Math.max(0,Math.min(1,child.opacity))};
}
export function ancestorGroupOpacity(layer:Layer,layers:Layer[],frame:number,skip:ReadonlySet<string>=new Set(),fps=30):number{
 let opacity=1,cur=layer.parentId;const seen=new Set([layer.id]);
 while(cur&&!seen.has(cur)){seen.add(cur);const parent=layers.find(l=>l.id===cur);if(!parent)break;if(parent.kind==='group'&&!skip.has(parent.id))opacity*=Math.max(0,Math.min(1,sampleLayerPose(parent,frame,layers,fps).opacity));cur=parent.parentId}
 return opacity;
}
export function inheritedPlanarPose<T extends GroupPose>(layer:Layer,local:T,layers:Layer[],frame:number,width:number,height:number,fps=30):T{
 let pose=local,cur=layer.parentId;const seen=new Set([layer.id]);
 while(cur&&!seen.has(cur)){seen.add(cur);const parent=layers.find(l=>l.id===cur);if(!parent||parent.kind!=='group')break;pose=composeGroupPose(sampleLayerPose(parent,frame,layers,fps),pose,width,height);cur=parent.parentId}
 return pose;
}
