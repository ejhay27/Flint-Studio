/** Byte-bounded LRU. Eviction can be deferred until the end of a render pass,
 * so resources already referenced by the scene are never disposed mid-draw. */
export class ResourceCache<K,V>{
 private entries=new Map<K,{value:V;bytes:number}>();
 private used=0;
 constructor(readonly maxBytes:number,readonly maxEntries:number,private measure:(value:V)=>number,private dispose:(value:V)=>void=()=>{}){}
 get size(){return this.entries.size}
 get bytes(){return this.used}
 get(key:K){const item=this.entries.get(key);if(!item)return undefined;this.entries.delete(key);this.entries.set(key,item);return item.value}
 peek(key:K){return this.entries.get(key)?.value}
 values(){return Array.from(this.entries.values(),e=>e.value)}
 hasValue(value:V){for(const e of this.entries.values())if(e.value===value)return true;return false}
 set(key:K,value:V,defer=false){const old=this.entries.get(key);if(old){this.used-=old.bytes;this.entries.delete(key);if(old.value!==value)this.dispose(old.value)}const n=this.measure(value),bytes=Number.isFinite(n)?Math.max(0,n):Infinity;this.entries.set(key,{value,bytes});this.used+=bytes;if(!defer)this.trim()}
 delete(key:K){const e=this.entries.get(key);if(!e)return;this.entries.delete(key);this.used=0;for(const item of this.entries.values())this.used+=item.bytes;this.dispose(e.value)}
 trim(){while(this.entries.size&&(this.used>this.maxBytes||this.entries.size>this.maxEntries)){const first=this.entries.keys().next();if(first.done)break;this.delete(first.value)}}
 clear(){for(const e of this.entries.values())this.dispose(e.value);this.entries.clear();this.used=0}
}
export const MiB=1048576;
export function textureBytes(width:number,height:number,mipmaps=false){return Math.max(0,width)*Math.max(0,height)*4*(mipmaps?4/3:1)}
export function boundedRasterSize(width:number,height:number,maxDimension:number){const scale=Math.min(1,maxDimension/Math.max(1,width,height));return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}}
