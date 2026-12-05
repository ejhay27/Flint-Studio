import {hasPresets} from './animationPresets';
import {hasExpressions} from './motionExpressions';
import {composeGroupPose,sampleLayerPose} from './groupMotion';
export {composeGroupPose} from './groupMotion';
import type {Layer} from './workspace';
/** Grouping uses composition-centred local coordinates, matching worldMatrix. */
export function groupLayers(layers:Layer[],ids:string[],group:Layer):Layer[]{
 const selected=layers.filter(l=>ids.includes(l.id));
 if(selected.length<2)throw Error('Select at least two layers.');
 if(selected.some(l=>l.locked||l.kind==='camera'))throw Error('Unlock selected layers and exclude cameras.');
 const parent=selected[0].parentId;
 if(selected.some(l=>l.parentId!==parent))throw Error('Group layers from the same parent to preserve their transforms.');
 if(parent&&layers.find(l=>l.id===parent)?.locked)throw Error('Unlock the parent group first.');
 const selectedSet=new Set(selected.map(l=>l.id)),first=layers.findIndex(l=>selectedSet.has(l.id));
 const result=layers.map(l=>selectedSet.has(l.id)?{...l,parentId:group.id}:l);
 result.splice(first,0,{...group,parentId:parent});return result;
}
export function ungroupLayers(layers:Layer[],groupId:string,width:number,height:number,totalFrames?:number):Layer[]{
 const g=layers.find(l=>l.id===groupId);
 if(!g||g.kind!=='group')throw Error('Select a group layer.');
 const children=layers.filter(l=>l.parentId===g.id);
 if(g.locked||children.some(l=>l.locked))throw Error('Unlock the group and its children before ungrouping.');
 if(hasPresets(g.animationPresets)||hasExpressions(g.motionExpressions)||g.motionPath?.enabled||g.groupIsolation||g.rotationX||g.rotationY||g.keys.some(k=>k.rotationX||k.rotationY)||g.effects?.length||g.masks?.length||g.beatSync||g.trackAttach?.enabled||g.stabilize?.enabled||g.trackMatte||g.cornerPin?.enabled)
  throw Error('This group has 3D tilt or compositing settings. Reset those or use a pre-composition before ungrouping.');
 if((g.rotation||g.keys.some(k=>k.rotation))&&(children.some(l=>l.rotationX||l.rotationY||l.keys.some(k=>k.rotationX||k.rotationY))))throw Error('Ungrouping rotated 3D children requires transform baking.');
 const transformed=g.keys.length>0||g.x!==width/2||g.y!==height/2||g.z!==0||g.scale!==1||g.rotation!==0||g.opacity!==1;
 if(transformed&&children.some(l=>hasPresets(l.animationPresets)||hasExpressions(l.motionExpressions)||l.motionPath?.enabled||l.trackAttach?.enabled||l.stabilize?.enabled||l.beatSync||l.textAnimations?.some(a=>a.enabled)||l.booleanLink))throw Error('Ungrouping motion-linked children requires transform baking.');
 if(g.keys.length){
  if(!Number.isSafeInteger(totalFrames)||!totalFrames||totalFrames<1)throw Error('Group animation baking requires a valid composition frame count.');
  if(totalFrames*children.length>20000)throw Error('Animated ungroup exceeds the 20,000-key mobile safety limit. Shorten the composition or use a pre-composition.');
  if(children.some(l=>l.kind==='camera'||l.kind==='audio'||l.kind==='comp'||l.kind==='adjustment'||l.kind==='particle'))throw Error('Animated baking currently supports visual 2D layers and subgroups.');
  return layers.filter(l=>l.id!==g.id).map(l=>{
   if(l.parentId!==g.id)return l;
   const keys=Array.from({length:totalFrames},(_,frame)=>({frame,...composeGroupPose(sampleLayerPose(g,frame),sampleLayerPose(l,frame),width,height)}));
   const {frame:_,...base}=keys[0];return {...l,...base,parentId:g.parentId,visible:g.visible&&l.visible,keys,easing:'Linear',handleIn:undefined,handleOut:undefined};
  });
 }
 return layers.filter(l=>l.id!==g.id).map(l=>l.parentId!==g.id?l:{...composeGroupPose(g,l,width,height),parentId:g.parentId,visible:g.visible&&l.visible,keys:l.keys.map(k=>composeGroupPose(g,k,width,height))});
}
