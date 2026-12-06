import type {Layer,Project} from './workspace';
export type AssetKind='image'|'video'|'audio';
export type ProjectAsset={mediaId:string;name:string;kind:AssetKind;bin:string;tags:string[];favorite:boolean;duration?:number;size?:number};
export const MAX_CATALOG=4096;
const clean=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
export function normalizeAssets(v:unknown):ProjectAsset[]{
 if(!Array.isArray(v))return [];const map=new Map<string,ProjectAsset>();
 for(const a of v.slice(0,MAX_CATALOG)){if(!a||typeof a.mediaId!=='string'||!a.mediaId||a.mediaId.length>256||!['image','video','audio'].includes(a.kind)||map.has(a.mediaId))continue;
 map.set(a.mediaId,{mediaId:a.mediaId,name:clean(a.name,160)||'Untitled asset',kind:a.kind,bin:clean(a.bin,60),tags:Array.isArray(a.tags)?[...new Set<string>(a.tags.slice(0,16).map((x:unknown)=>clean(x,32)).filter(Boolean))]:[],favorite:!!a.favorite,...(typeof a.duration==='number'&&Number.isFinite(a.duration)&&a.duration>0?{duration:a.duration}:{}),...(Number.isSafeInteger(a.size)&&a.size>=0?{size:a.size}:{})});
 }return [...map.values()];
}
export function mediaLayers(layers:Layer[]):Layer[]{const result:Layer[]=[];const walk=(items:Layer[],depth:number)=>{if(depth>16)return;for(const l of items){if(['image','video','audio'].includes(l.kind))result.push(l);if(l.compLayers)walk(l.compLayers,depth+1)}};walk(layers,0);return result}
export function assetFromLayer(l:Layer):ProjectAsset|undefined{
 if(!l.mediaId||!['image','video','audio'].includes(l.kind))return;
 return {mediaId:l.mediaId,name:l.fileName||l.name,kind:l.kind as AssetKind,bin:'',tags:[],favorite:false,duration:l.kind==='audio'?l.audioDuration:l.videoSourceDuration};
}
export function assetCatalog(p:Pick<Project,'layers'|'assets'>):ProjectAsset[]{
 const map=new Map(normalizeAssets(p.assets).map(a=>[a.mediaId,a]));
 for(const l of mediaLayers(p.layers)){const a=assetFromLayer(l);if(a&&!map.has(a.mediaId)&&map.size<MAX_CATALOG)map.set(a.mediaId,a)}
 return [...map.values()];
}
export function upsertAsset(items:ProjectAsset[]|undefined,a:ProjectAsset){const old=normalizeAssets(items);return normalizeAssets([...old.filter(x=>x.mediaId!==a.mediaId),{...a,...(old.find(x=>x.mediaId===a.mediaId)||{})}])}
export function assetUsage(layers:Layer[]){const map=new Map<string,number>();for(const l of mediaLayers(layers))if(l.mediaId)map.set(l.mediaId,(map.get(l.mediaId)||0)+1);return map}
export function filterAssets(items:ProjectAsset[],uses:Map<string,number>,query:string,filter:string,bin:string){
 const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return items.filter(a=>(!bin||a.bin===bin)&&(filter==='all'||filter==='favorite'&&a.favorite||filter==='unused'&&!uses.has(a.mediaId)||filter===a.kind)&&terms.every(t=>[a.name,a.kind,a.bin,...a.tags].join(' ').toLowerCase().includes(t)));
}
/** Removal is catalog-only: never deletes shared IndexedDB originals. */
export function removeUnusedAsset(p:Project,id:string):Project{
 if(assetUsage(p.layers).has(id))return p;return {...p,assets:assetCatalog(p).filter(a=>a.mediaId!==id)};
}
