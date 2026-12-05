import type {Layer,Project} from './workspace';
export type IsolatedGroup={group:Layer;children:Layer[]};
/** Shared-depth isolation is safe only when no child needs its own pass.
 * The render order is unchanged: an isolated pass replaces a contiguous child run. */
export function groupIsolationReason(project:Project,group:Layer):string|undefined{
 if(group.kind!=='group')return 'Select a group.';
 if(group.parentId)return 'Nested isolated groups are not supported yet.';
 if(group.trackMatte||group.cornerPin?.enabled)return 'Group track mattes and corner pins require a dedicated nested pass.';
 const children=project.layers.filter(l=>l.parentId===group.id);
 if(!children.length)return 'Add visual layers to this group.';
 if(children.some(l=>!['shape','text','image','video'].includes(l.kind)))return 'Isolation currently supports shape, text, image and video children.';
 if(children.some(l=>l.effects?.some(e=>e.enabled)||l.masks?.some(m=>m.enabled&&m.opacity>0)||l.trackMatte||l.cornerPin?.enabled||(l.blendMode&&l.blendMode!=='normal')))return 'A child uses a separate compositing pass. Use a pre-composition for this group.';
 const ids=new Set(children.map(l=>l.id));
 if(project.layers.some(l=>l.trackMatte&&(ids.has(l.trackMatte.sourceId)||l.trackMatte.sourceId===group.id)))return 'A track matte references this group or a child.';
 if(project.transitions?.some(t=>t.enabled&&(ids.has(t.from)||ids.has(t.to))))return 'Child transitions require separate passes.';
 if(project.layers.some(l=>l.parentId&&ids.has(l.parentId)))return 'Nested parenting requires a dedicated group pass.';
 const drawable=project.layers.filter(l=>!['group','audio','camera','null'].includes(l.kind));
 const indices=drawable.flatMap((l,i)=>ids.has(l.id)?[i]:[]);
 if(indices.length&&indices[indices.length-1]-indices[0]+1!==indices.length)return 'Move the group children together in the timeline before isolating.';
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
