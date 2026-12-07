/** Exact-key reusable resources. Only retired resources are budgeted here;
 * active render targets remain owned by the compositor. */
export class SpareResourcePool<T>{
 private entries:{key:string;value:T;bytes:number}[]=[];
 private used=0;
 allocations=0;reuses=0;evictions=0;
 constructor(readonly maxBytes:number,readonly maxEntries:number,private destroy:(v:T)=>void){}
 get bytes(){return this.used}
 get size(){return this.entries.length}
 acquire(key:string,create:()=>T):T{
  const i=this.entries.findIndex(e=>e.key===key);
  if(i>=0){const [entry]=this.entries.splice(i,1);this.used-=entry.bytes;this.reuses++;return entry.value}
  const value=create();this.allocations++;return value;
 }
 retire(key:string,value:T,bytes:number){
  if(this.entries.some(e=>e.value===value))return;
  if(!Number.isFinite(bytes)||bytes<=0||bytes>this.maxBytes||this.maxEntries<1){this.destroy(value);this.evictions++;return}
  this.entries.push({key,value,bytes});this.used+=bytes;
  while(this.used>this.maxBytes||this.entries.length>this.maxEntries){const oldest=this.entries.shift()!;this.used-=oldest.bytes;this.destroy(oldest.value);this.evictions++}
 }
 clear(){for(const e of this.entries){this.destroy(e.value);this.evictions++}this.entries=[];this.used=0}
}
export function targetKey(width:number,height:number,depth:boolean,sampleDepth:boolean){return [width,height,depth?1:0,sampleDepth?1:0].join(':')}
/** Conservative logical attachment estimate, not actual driver allocation. */
export function targetBytes(width:number,height:number,depth:boolean){return width*height*(depth?8:4)}
