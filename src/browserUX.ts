import type {Layer} from './workspace';
import type {TransitionDef} from './transitions';
export const isMedia=(l:Layer)=>['image','video','audio'].includes(l.kind);
export const isTransitionClip=(l:Layer)=>['video','image','text','shape'].includes(l.kind);
export function findLayers(layers:Layer[],query:string,filter:string){
 const q=query.trim().toLowerCase();
 return layers.filter(l=>(filter==='all'||filter==='media'&&isMedia(l)||l.kind===filter)&&(!q||[l.name,l.fileName,l.kind].some(v=>v?.toLowerCase().includes(q))));
}
/** Same incoming-start boundary as the existing compositor; never extend clips. */
export function transitionOverlap(from?:Layer,to?:Layer){
 if(!from||!to||from.id===to.id||from.parentId!==to.parentId||!isTransitionClip(from)||!isTransitionClip(to)||from.start>to.start)return 0;
 if(![from.start,from.duration,to.start,to.duration].every(Number.isFinite))return 0;
 return Math.max(0,Math.floor(Math.min(from.start+from.duration-to.start,to.duration)));
}
export function preferredTransitionPair(layers:Layer[],selected:string,frame:number){
 const visual=layers.filter(isTransitionClip);
 let chosen:{from:string;to:string;rank:number;distance:number}|undefined;
 for(const from of visual)for(const to of visual){
  if(!transitionOverlap(from,to))continue;
  const rank=from.id===selected?2:to.id===selected?1:0,distance=Math.abs(to.start-frame);
  if(!chosen||rank>chosen.rank||rank===chosen.rank&&distance<chosen.distance)chosen={from:from.id,to:to.id,rank,distance};
 }
 if(chosen)return {from:chosen.from,to:chosen.to};
 const from=visual.find(l=>l.id===selected)||visual[0];
 return {from:from?.id||'',to:visual.find(l=>l.id!==from?.id)?.id||''};
}
export function searchTransitions(items:TransitionDef[],query:string,category:string){
 const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return items.filter(t=>(category==='All'||t.category===category)&&words.every(w=>(t.name+' '+t.category+' '+t.description).toLowerCase().includes(w)));
}
