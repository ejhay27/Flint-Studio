import type {Layer,Project} from './workspace';
export const MAX_ISOLATION_DEPTH=3;
export type IsolatedGroup={group:Layer;children:Layer[]};
/** Contiguous subtree replacement preserves the original order of unrelated layers. */
export function groupIsolationReason(project:Project,group:Layer):string|undefined{
 if(group.kind!=='group')return 'Select a group.';
 const seen=new Set<string>(),ids=new Set<string>();
 const visit=(g:Layer,depth:number):string|undefined=>{
  if(seen.has(g.id)||depth>MAX_ISOLATION_DEPTH)return 'Cyclic or overly deep isolated groups are not supported (maximum 3 levels).';
  seen.add(g.id);
  if(g.trackMatte||g.cornerPin?.enabled)return 'Group track mattes and corner pins are not supported yet.';
  const kids=project.layers.filter(l=>l.parentId===g.id);
  if(!kids.length)return 'Add visual layers to this group.';
  for(const l of kids){
   if(l.kind==='group'){if(!l.groupIsolation)return 'Enable isolation on the inner group first.';const error=visit(l,depth+1);if(error)return error;continue}
   if(!['shape','text','image','video','adjustment'].includes(l.kind))return 'Isolation currently supports shapes, text, images, video and adjustments.';
   if(l.trackMatte)return 'Track mattes inside isolated groups are not supported yet.';
   ids.add(l.id);
   if(project.layers.some(x=>x.parentId===l.id))return 'Non-group parent chains require a separate pass.';
  }
  return undefined;
 };
 const reason=visit(group,1);if(reason)return reason;
 if(project.layers.some(l=>l.trackMatte&&(ids.has(l.trackMatte.sourceId)||seen.has(l.trackMatte.sourceId))))return 'A track matte references this group or a child.';
 const drawable=project.layers.filter(l=>!['group','audio','camera','null'].includes(l.kind));
 const indices=drawable.flatMap((l,i)=>ids.has(l.id)?[i]:[]);
 if(indices.length&&indices[indices.length-1]-indices[0]+1!==indices.length)return 'Move the group children together in the timeline before isolating.';
 for(const id of seen){if(id===group.id)continue;const nested=project.layers.find(l=>l.id===id)!;const descendants=project.layers.filter(l=>{let cur=l.parentId;const checked=new Set<string>();while(cur&&!checked.has(cur)){if(cur===nested.id)return true;checked.add(cur);cur=project.layers.find(x=>x.id===cur)?.parentId}return false});
  const set=new Set(descendants.map(l=>l.id)),positions=drawable.flatMap((l,i)=>set.has(l.id)?[i]:[]);
  if(positions.length&&positions[positions.length-1]-positions[0]+1!==positions.length)return 'Move inner group children together before isolating.';
 }
 return undefined;
}
export function isolatedGroups(project:Project):{byChild:Map<string,IsolatedGroup>;ids:Set<string>}{
 const byChild=new Map<string,IsolatedGroup>(),ids=new Set<string>();
 for(const group of project.layers){
  if(group.kind!=='group'||!group.groupIsolation||groupIsolationReason(project,group))continue;
  const children=project.layers.filter(l=>l.parentId===group.id),plan={group,children};
  ids.add(group.id);for(const child of children)byChild.set(child.id,plan);
 }
 return {byChild,ids};
}
/** undefined: directly in this scope; null: outside scope; group: child pass. */
export function isolationOwner(id:string,scope:string|undefined,byChild:ReadonlyMap<string,IsolatedGroup>):IsolatedGroup|null|undefined{
 let current=id,owner=byChild.get(current),last:IsolatedGroup|undefined;
 const seen=new Set<string>();
 while(owner&&!seen.has(owner.group.id)){
  if(owner.group.id===scope)return last;
  seen.add(owner.group.id);last=owner;current=owner.group.id;owner=byChild.get(current);
 }
 return scope?null:last;
}
