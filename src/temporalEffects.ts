import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
export const TEMPORAL_EFFECTS:EffectDefinition[]=[
 {id:'frame-echo',name:'Frame Echo',category:'Temporal',description:'Composites the previous rendered frame behind the current frame. History starts at playback or export range start.',shader:86,kinds,params:[{key:'strength',label:'Echo opacity',initial:.55,min:0,max:1,step:.01}]},
 {id:'frame-blend',name:'Frame Blend',category:'Temporal',description:'Mixes the current and previous rendered frames in premultiplied alpha.',shader:87,kinds,params:[{key:'strength',label:'Previous frame weight',initial:.45,min:0,max:1,step:.01}]},
 {id:'time-trail',name:'Time Trail',category:'Temporal',description:'Accumulates fading previous output behind the current frame. Resets after discontinuities.',shader:88,kinds,params:[{key:'strength',label:'Persistence',initial:.76,min:0,max:.95,step:.01}]},
 {id:'motion-smear',name:'Motion Smear',category:'Temporal',description:'Blends actual previous output in changing pixel regions; not optical flow or vector blur.',shader:89,kinds,params:[{key:'strength',label:'Persistence',initial:.65,min:0,max:.95,step:.01},{key:'threshold',label:'Change threshold',initial:.08,min:.01,max:.6,step:.01}]},
];
export const isTemporalShader=(type:number)=>Number.isInteger(type)&&type>=86&&type<=89;
export function temporalVector(e:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=TEMPORAL_EFFECTS.find(d=>d.id===e.type);if(!d)return;
 const a=d.params.map(p=>{const x=v[p.key];return Math.max(p.min!,Math.min(p.max!,typeof x==='number'&&Number.isFinite(x)?x:Number(p.initial)))});
 return [a[0]??0,a[1]??0,0,0];
}
export type TemporalTick={frame:number;step:number;revision:unknown;session:'preview'|'export'|'demo'};
type Entry<T>={previous:T;current:T;frame:number;hasPrevious:boolean;bytes:number};
export function temporalDimensions(w:number,h:number){const s=Math.min(1,960/Math.max(w,h),Math.sqrt(518400/(w*h)));return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))] as const}
export class TemporalHistory<T>{
 private entries=new Map<string,Entry<T>>();
 private tick:TemporalTick|null=null;
 private touched=new Set<string>();
 bytes=0;
 constructor(private budget:number,private create:(w:number,h:number)=>T,private destroy:(t:T)=>void,private maxSlots=8){}
 get size(){return this.entries.size}
 clear(){for(const e of this.entries.values()){this.destroy(e.previous);this.destroy(e.current)}this.entries.clear();this.touched.clear();this.bytes=0;this.tick=null}
 begin(tick:TemporalTick){
  const old=this.tick,delta=old?tick.frame-old.frame:NaN;
  if(!Number.isFinite(tick.frame)||!Number.isFinite(tick.step)||tick.step<=0){this.clear();return}
  if(!old||old.session!==tick.session||old.revision!==tick.revision||Math.abs(old.step-tick.step)>1e-6||(Math.abs(delta)>1e-6&&Math.abs(delta-tick.step)>1e-5))this.clear();
  this.tick=tick;this.touched.clear();
 }
 get(key:string,w:number,h:number){
  if(!this.tick)return null;
  key=JSON.stringify([key,w,h]);this.touched.add(key);
  let e=this.entries.get(key);const frame=this.tick.frame;
  if(!e){
   const bytes=w*h*8;if(!Number.isSafeInteger(bytes)||bytes<=0||this.bytes+bytes>this.budget||this.entries.size>=this.maxSlots)return null;
   const previous=this.create(w,h);let current:T;try{current=this.create(w,h)}catch(error){this.destroy(previous);throw error}
   e={previous,current,frame,hasPrevious:false,bytes};this.entries.set(key,e);this.bytes+=bytes;
  }else if(Math.abs(frame-e.frame)>1e-6){
   const prior=e.previous;e.previous=e.current;e.current=prior;
   e.hasPrevious=Math.abs(frame-e.frame-this.tick.step)<1e-5;e.frame=frame;
  }
  return e;
 }
 end(){for(const [key,e] of this.entries){if(!this.touched.has(key)){this.destroy(e.previous);this.destroy(e.current);this.bytes-=e.bytes;this.entries.delete(key)}}}
}
export const TEMPORAL_FRAG=`
varying vec2 vUv;
uniform sampler2D tCurrent;
uniform sampler2D tPrevious;
uniform int uMode;
uniform vec2 uParams;
uniform bool uHistory;
void main(){
 vec4 c=texture2D(tCurrent,vUv);
 if(!uHistory||uParams.x<=0.){gl_FragColor=c;return;}
 vec4 h=texture2D(tPrevious,vUv);
 float w=clamp(uParams.x,0.,1.);
 if(uMode==89){float change=length(c.rgb*c.a-h.rgb*h.a)+abs(c.a-h.a);w*=smoothstep(uParams.y,uParams.y+.15,change);}
 float a;vec3 rgb;
 if(uMode==86||uMode==88){a=c.a+h.a*w*(1.-c.a);rgb=c.rgb*c.a+h.rgb*h.a*w*(1.-c.a);}
 else {a=mix(c.a,h.a,w);rgb=mix(c.rgb*c.a,h.rgb*h.a,w);}
 gl_FragColor=vec4(a>1e-5?rgb/a:vec3(0.),a);
}
`;
