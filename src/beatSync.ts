import type {BeatHit} from './beatDetection';
export type BeatFilter='all'|'bass'|'impact'|'both';
export type BeatShape='linear'|'smooth'|'exponential';
export type BeatSync={target:'scale'|'opacity'|'rotation';amount:number;decay:number;sourceId?:string;filter?:BeatFilter;shape?:BeatShape;minStrength?:number;weighted?:boolean;offsetMs?:number};
export type BeatSource={start:number;duration:number;audioOffset?:number;beats?:number[];beatHits?:BeatHit[]};
export type PlacedBeat={frame:number;kind:BeatHit['kind']|'unknown';strength:number};
const bound=(v:unknown,d:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,v)):d;
export function normalizeBeatSync(value:unknown):BeatSync|undefined{
 if(!value||typeof value!=='object')return;
 const p=value as Partial<BeatSync>;
 return {target:p.target==='opacity'||p.target==='rotation'?p.target:'scale',amount:bound(p.amount,.18,0,1),decay:bound(p.decay,8,1,300),sourceId:typeof p.sourceId==='string'&&p.sourceId?p.sourceId:undefined,filter:p.filter==='bass'||p.filter==='impact'||p.filter==='both'?p.filter:'all',shape:p.shape==='smooth'||p.shape==='exponential'?p.shape:'linear',minStrength:bound(p.minStrength,0,0,1),weighted:p.weighted===true,offsetMs:bound(p.offsetMs,0,-500,500)};
}
export function normalizeBeatHits(value:unknown):BeatHit[]|undefined{
 if(!Array.isArray(value))return;
 return value.slice(0,100000).filter(h=>h&&Number.isFinite(h.time)&&h.time>=0&&['bass','impact','both'].includes(h.kind)).map(h=>({time:h.time,kind:h.kind,...(typeof h.strength==='number'&&Number.isFinite(h.strength)?{strength:bound(h.strength,1,0,1)}:{})})).sort((a,b)=>a.time-b.time);
}
const cache=new WeakMap<BeatSource,Map<string,PlacedBeat[]>>();
export function placedBeats(source:BeatSource|undefined,fps:number,filter:BeatFilter='all',minStrength=0,offsetMs=0):PlacedBeat[]{
 if(!source||!Number.isFinite(fps)||fps<=0||!Number.isFinite(source.start)||!Number.isFinite(source.duration)||source.duration<=0)return [];
 const key=JSON.stringify([fps,filter,minStrength,offsetMs]);let entries=cache.get(source);if(!entries){entries=new Map();cache.set(source,entries)}
 const hit=entries.get(key);if(hit)return hit;
 const rows:PlacedBeat[]=[];
 const end=source.start+source.duration,offset=bound(source.audioOffset,0,0,Number.MAX_SAFE_INTEGER),shift=bound(offsetMs,0,-500,500)*fps/1000;
 const add=(time:number,kind:PlacedBeat['kind'],strength:number)=>{
  if(!Number.isFinite(time)||time<0||strength<minStrength)return;
  if(filter!=='all'&&(kind==='unknown'||kind!==filter&&kind!=='both'||filter==='both'&&kind!=='both'))return;
  const raw=source.start+time*fps-offset;if(raw<source.start-1e-7||raw>=end)return;
  const frame=raw+shift;if(frame>=source.start-1e-7&&frame<end)rows.push({frame:Math.max(source.start,frame),kind,strength});
 };
 if(source.beatHits?.length){for(const h of source.beatHits)add(h.time,h.kind,bound(h.strength,1,0,1))}
 else for(const t of source.beats||[])add(t,'unknown',1);
 rows.sort((a,b)=>a.frame-b.frame);
 if(entries.size>=16)entries.clear();entries.set(key,rows);return rows;
}
export function beatPulse(rows:PlacedBeat[],frame:number,decay:number,shape:BeatShape='linear',weighted=false){
 if(!Number.isFinite(frame)||!Number.isFinite(decay)||decay<=0)return 0;
 let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].frame<=frame+1e-7)lo=mid+1;else hi=mid}
 let result=0;
 for(let i=lo-1;i>=0;i--){const t=Math.max(0,frame-rows[i].frame)/decay;if(t>=1)break;
  const v=shape==='smooth'?1-t*t*(3-2*t):shape==='exponential'?(Math.exp(-4*t)-Math.exp(-4))/(1-Math.exp(-4)):1-t;
  result=Math.max(result,v*(weighted?rows[i].strength:1));if(result>=1)break;
 }
 return result;
}
export function beatCutFrames(rows:PlacedBeat[],start:number,duration:number,minGap=1,every=1){
 const end=start+duration,gap=Math.max(1,Math.round(minGap)),stride=Math.max(1,Math.round(every));
 const frames=[...new Set(rows.map(r=>Math.round(r.frame)).filter(f=>f>=start+gap&&f<=end-gap))].sort((a,b)=>a-b);
 const result:number[]=[];for(let i=0;i<frames.length;i+=stride){const f=frames[i];if(f-(result[result.length-1]??start)>=gap)result.push(f)}return result;
}
/** Frame-sampled bake preserves the live envelope at integer composition frames.
 * Returns null rather than silently dropping keys above the editor's budget. */
export function bakePulseFrames(rows:PlacedBeat[],start:number,duration:number,conf:BeatSync,limit=1200){
 const first=Math.ceil(start),last=Math.ceil(start+duration)-1;if(last<first)return [];
 const frames=new Set<number>([first,last]);
 for(const r of rows){
  if(r.frame+conf.decay<first||r.frame>last)continue;
  const lo=Math.max(first,Math.floor(r.frame)-1),hi=Math.min(last,Math.ceil(r.frame+conf.decay)+1);
  for(let f=lo;f<=hi;f++){frames.add(f);if(frames.size>limit)return null}
 }
 return [...frames].sort((a,b)=>a-b).map(frame=>({frame,pulse:beatPulse(rows,frame,conf.decay,conf.shape,conf.weighted)*conf.amount}));
}
