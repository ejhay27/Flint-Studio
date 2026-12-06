import type {Mask} from './masking';
export const MASK_FIELDS=['opacity','featherX','featherY','expansion','x','y','scale','rotation'] as const;
export type MaskValues=Pick<Mask,typeof MASK_FIELDS[number]>;
export type MaskPropertyKey=MaskValues&{frame:number};
export type MaskTrackKey={frame:number;dx:number;dy:number};
export const MAX_MASK_PROPERTY_KEYS=240,MAX_MASK_TRACK_KEYS=2400;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const bounds:Record<keyof MaskValues,[number,number,number]>={opacity:[0,1,1],featherX:[0,500,0],featherY:[0,500,0],expansion:[-500,500,0],x:[-100000,100000,0],y:[-100000,100000,0],scale:[.01,100,1],rotation:[-36000,36000,0]};
export function cleanMaskValues(v:Partial<MaskValues>,base?:MaskValues):MaskValues{
 return Object.fromEntries(MASK_FIELDS.map(k=>{const [lo,hi,d]=bounds[k];return [k,clamp(finite(v[k],base?.[k]??d),lo,hi)]})) as MaskValues;
}
const validFrame=(f:unknown):f is number=>typeof f==='number'&&Number.isSafeInteger(f)&&Math.abs(f)<=10000000;
export function normalizeMaskPropertyKeys(value:unknown,base:MaskValues):MaskPropertyKey[]{
 const map=new Map<number,MaskPropertyKey>();if(Array.isArray(value))for(const k of value.slice(0,MAX_MASK_PROPERTY_KEYS))if(k&&validFrame(k.frame))map.set(k.frame,{frame:k.frame,...cleanMaskValues(k,base)});return [...map.values()].sort((a,b)=>a.frame-b.frame);
}
export function normalizeMaskTrackKeys(value:unknown):MaskTrackKey[]{
 const map=new Map<number,MaskTrackKey>();if(Array.isArray(value))for(const k of value.slice(0,MAX_MASK_TRACK_KEYS))if(k&&validFrame(k.frame)&&Number.isFinite(k.dx)&&Number.isFinite(k.dy))map.set(k.frame,{frame:k.frame,dx:clamp(k.dx,-100000,100000),dy:clamp(k.dy,-100000,100000)});return [...map.values()].sort((a,b)=>a.frame-b.frame);
}
const easing=(t:number,mode?:string)=>mode==='Hold'?0:mode==='Ease in'?t*t:mode==='Ease out'?1-(1-t)**2:mode==='Ease in out'?t<.5?2*t*t:1-(-2*t+2)**2/2:t;
function bracket<T extends {frame:number}>(keys:T[],f:number):[T,T,number]{
 if(f<=keys[0].frame)return [keys[0],keys[0],0];const end=keys[keys.length-1];if(f>=end.frame)return [end,end,0];let lo=0,hi=keys.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(keys[m].frame<=f)lo=m;else hi=m}return [keys[lo],keys[hi],(f-keys[lo].frame)/(keys[hi].frame-keys[lo].frame)];
}
export function maskValuesAt(m:Mask,frame:number):MaskValues{
 const base=cleanMaskValues(m),keys=m.propertyKeys||[];if(!keys.length)return base;
 const [a,b,t]=bracket(keys,frame),u=easing(t,m.propertyEasing);
 return cleanMaskValues(Object.fromEntries(MASK_FIELDS.map(k=>[k,a[k]+(b[k]-a[k])*u])) as MaskValues);
}
export function maskTrackAt(m:Mask,frame:number):{dx:number;dy:number}{
 const keys=m.trackKeys||[];if(!keys.length||m.trackingEnabled===false)return {dx:0,dy:0};const [a,b,t]=bracket(keys,frame);return {dx:a.dx+(b.dx-a.dx)*t,dy:a.dy+(b.dy-a.dy)*t};
}
export function evaluatedMask(m:Mask,frame:number):Mask{
 const v=maskValuesAt(m,frame),t=maskTrackAt(m,frame);return {...m,...v,x:v.x+t.dx,y:v.y+t.dy};
}
export function keyMaskValues(m:Mask,frame:number,patch:Partial<MaskValues>):MaskPropertyKey[]{
 if(!validFrame(frame))throw Error('Invalid mask keyframe.');const keys=m.propertyKeys||[];if(keys.length>=MAX_MASK_PROPERTY_KEYS&&!keys.some(k=>k.frame===frame))throw Error('Maximum 240 mask property keys.');
 return [...keys.filter(k=>k.frame!==frame),{frame,...cleanMaskValues({...maskValuesAt(m,frame),...patch})}].sort((a,b)=>a.frame-b.frame);
}
type TrackFrame={frame:number;points:{nx:number;ny:number;confidence:number}[]};
/** Bake a selected tracked feature into a separate translation curve, keeping manual geometry intact. */
export function maskTrackFromFrames(frames:TrackFrame[],reference:number,index:number,width:number,height:number,minConfidence=.35):MaskTrackKey[]{
 const valid=frames.filter(f=>validFrame(f.frame)&&f.points[index]&&Number.isFinite(f.points[index].nx)&&Number.isFinite(f.points[index].ny)&&f.points[index].confidence>=minConfidence).sort((a,b)=>a.frame-b.frame);
 if(valid.length<2)throw Error('At least two confident tracking samples are required.');
 const ref=valid.reduce((a,b)=>Math.abs(a.frame-reference)<=Math.abs(b.frame-reference)?a:b),p=ref.points[index];
 const stride=Math.max(1,Math.ceil(valid.length/(MAX_MASK_TRACK_KEYS-2)));
 const picked=valid.filter((f,i)=>i%stride===0||f===ref||i===valid.length-1);
 return normalizeMaskTrackKeys(picked.map(f=>({frame:f.frame,dx:(f.points[index].nx-p.nx)*width,dy:(f.points[index].ny-p.ny)*height})));
}
export function shiftMaskAnimation(m:Mask,delta:number):Mask{return {...m,keys:m.keys.map(k=>({...k,frame:k.frame+delta})),propertyKeys:m.propertyKeys?.map(k=>({...k,frame:k.frame+delta})),trackKeys:m.trackKeys?.map(k=>({...k,frame:k.frame+delta}))}}
export function maskCompositeOperation(mode:Mask['mode']):GlobalCompositeOperation{return mode==='subtract'?'destination-out':mode==='intersect'?'destination-in':mode==='exclude'||mode==='difference'?'xor':'source-over'}
