import type {Layer} from './workspace';
export type GroupRow={layer:Layer;depth:number;childCount:number};
/** Presentation only: never mutates or reorders the composition's render stack.
 * Invalid or cyclic parent chains are treated as roots instead of hiding layers. */
export function groupRows(layers:Layer[],collapsed:ReadonlySet<string>):GroupRow[]{
 const groups=new Set(layers.filter(l=>l.kind==='group').map(l=>l.id));
 const byId=new Map(layers.map(l=>[l.id,l]));
 const parent=new Map<string,string>();
 for(const l of layers){
  const p=l.parentId;if(!p||!groups.has(p)||p===l.id)continue;
  const seen=new Set([l.id]);let cur:string|undefined=p;
  while(cur&&groups.has(cur)&&!seen.has(cur)){seen.add(cur);cur=byId.get(cur)?.parentId}
  if(cur&&seen.has(cur))continue;
  parent.set(l.id,p);
 }
 const children=new Map<string,Layer[]>(),roots:Layer[]=[];
 for(const l of layers){const p=parent.get(l.id);if(!p)roots.push(l);else{const list=children.get(p)||[];list.push(l);children.set(p,list)}}
 const rows:GroupRow[]=[],stack=roots.slice().reverse().map(layer=>({layer,depth:0}));
 while(stack.length){const {layer,depth}=stack.pop()!;const kids=children.get(layer.id)||[];
  rows.push({layer,depth,childCount:kids.length});
  if(!collapsed.has(layer.id))for(let i=kids.length-1;i>=0;i--)stack.push({layer:kids[i],depth:depth+1});
 }
 return rows;
}
export function toggleGroup(collapsed:ReadonlySet<string>,id:string):Set<string>{
 const next=new Set(collapsed);if(next.has(id))next.delete(id);else next.add(id);return next;
}
