import {TRANSITIONS,type TransitionInstance} from './transitions';
import {fxEase,normalizeFxCurve} from './effectCurves';
type Clip={id:string;kind:string;start:number;duration:number;visible?:boolean;parentId?:string};
const known=new Set(TRANSITIONS.map(t=>t.id));
const visual=(c:Clip)=>['video','image','text','shape'].includes(c.kind);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function transitionProgressAt(t:TransitionInstance,frame:number,ease:(v:number,mode?:string)=>number){
 if(!Number.isFinite(frame)||!Number.isFinite(t.start)||!Number.isFinite(t.duration)||t.duration<=0)return 0;
 if(t.duration<=1)return 1;
 const p=clamp((frame-t.start)/(t.duration-1),0,1);
 if(p===0||p===1)return p;
 const v=t.curve?fxEase(p,normalizeFxCurve(t.curve)):ease(p,t.easing);
 return Number.isFinite(v)?clamp(v,0,1):p;
}
export function transitionIntensityAt(t:TransitionInstance,frame:number){
 const base=Number.isFinite(t.intensity)?clamp(t.intensity,0,2):1;
 if(!Number.isFinite(frame))return base;
 const keys=[...new Map((Array.isArray(t.keys)?t.keys:[]).filter(k=>k&&Number.isFinite(k.frame)&&Number.isFinite(k.intensity)).map(k=>[k.frame,{...k,intensity:clamp(k.intensity,0,2)}])).values()].sort((a,b)=>a.frame-b.frame);
 if(!keys.length)return base;
 if(frame<=keys[0].frame)return clamp(keys[0].intensity,0,2);
 if(frame>=keys[keys.length-1].frame)return clamp(keys[keys.length-1].intensity,0,2);
 for(let i=1;i<keys.length;i++){const a=keys[i-1],b=keys[i];if(frame<=b.frame){const f=(frame-a.frame)/(b.frame-a.frame);return clamp(a.intensity+(b.intensity-a.intensity)*f,0,2)}}
 return base;
}
/** Re-anchor to the incoming clip without extending source media. Invalid boundaries stay stored but do not render. */
export function resolveTransition(t:TransitionInstance,layers:Clip[]):TransitionInstance|null{
 if(!t||!known.has(t.type)||!Number.isFinite(t.start)||!Number.isFinite(t.duration))return null;
 const a=layers.find(c=>c.id===t.from),b=layers.find(c=>c.id===t.to);
 if(!a||!b||a.id===b.id||!visual(a)||!visual(b)||a.parentId!==b.parentId||a.start>b.start)return null;
 if(![a.start,b.start,a.duration,b.duration].every(Number.isFinite)||a.duration<=0||b.duration<=0||t.duration<=0)return null;
 const overlap=Math.floor(Math.min(a.start+a.duration-b.start,b.duration));
 if(!Number.isFinite(overlap)||overlap<1)return null;
 const start=b.start,duration=clamp(Math.round(t.duration),1,overlap),delta=start-t.start;
 return {...t,start,duration,direction:t.direction<0?-1:1,intensity:Number.isFinite(t.intensity)?clamp(t.intensity,0,2):1,keys:(Array.isArray(t.keys)?t.keys:[]).filter(k=>k&&Number.isFinite(k.frame)&&Number.isFinite(k.intensity)).map(k=>({...k,frame:k.frame+delta,intensity:clamp(k.intensity,0,2)}))};
}
export const transitionConflict=(a:TransitionInstance,b:TransitionInstance)=>a.enabled&&b.enabled&&(a.from===b.from||a.from===b.to||a.to===b.from||a.to===b.to)&&a.start<b.start+b.duration&&b.start<a.start+a.duration;
export function resolvedTransitions(items:TransitionInstance[]|undefined,layers:Clip[]){
 const result:TransitionInstance[]=[];
 for(const t of Array.isArray(items)?items:[]){const v=resolveTransition(t,layers);if(v?.enabled&&!result.some(r=>transitionConflict(r,v)))result.push(v)}
 return result;
}
/** Direction is a separate bit; the low bit always remains the clip's role. */
export const transitionRoleCode=(incoming:boolean,direction:number)=>(incoming?1:0)+(direction<0?2:0);
