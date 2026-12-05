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
type Pose=Pick<Layer,'x'|'y'|'z'|'scale'|'rotation'|'rotationX'|'rotationY'|'opacity'>;
export function composeGroupPose<T extends Pose>(group:Pose,child:T,width:number,height:number):T{
 const a=group.rotation*Math.PI/180,s=group.scale||1,x=(child.x-width/2)*s,y=(child.y-height/2)*s;
 return {...child,x:group.x+x*Math.cos(a)-y*Math.sin(a),y:group.y+x*Math.sin(a)+y*Math.cos(a),z:(group.z||0)+(child.z||0)*s,scale:s*(child.scale||1),rotation:group.rotation+child.rotation};
}
export function ungroupLayers(layers:Layer[],groupId:string,width:number,height:number):Layer[]{
 const g=layers.find(l=>l.id===groupId);
 if(!g||g.kind!=='group')throw Error('Select a group layer.');
 const children=layers.filter(l=>l.parentId===g.id);
 if(g.locked||children.some(l=>l.locked))throw Error('Unlock the group and its children before ungrouping.');
 if(g.keys.length||g.rotationX||g.rotationY||g.opacity!==1||g.effects?.length||g.masks?.length||g.beatSync||g.trackAttach?.enabled||g.stabilize?.enabled)
  throw Error('This group has animation, 3D tilt or compositing settings. Reset those or use a pre-composition before ungrouping.');
 if(g.rotation&&(children.some(l=>l.rotationX||l.rotationY||l.keys.some(k=>k.rotationX||k.rotationY))))throw Error('Ungrouping rotated 3D children requires transform baking.');
 const transformed=g.x!==width/2||g.y!==height/2||g.z!==0||g.scale!==1||g.rotation!==0;
 if(transformed&&children.some(l=>l.trackAttach?.enabled||l.stabilize?.enabled||l.beatSync))throw Error('Ungrouping motion-linked children requires transform baking.');
 return layers.filter(l=>l.id!==g.id).map(l=>l.parentId!==g.id?l:{...composeGroupPose(g,l,width,height),parentId:g.parentId,visible:g.visible&&l.visible,keys:l.keys.map(k=>composeGroupPose(g,k,width,height))});
}
