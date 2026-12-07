export type LightKind='directional'|'point'|'spot';
export type LightValues={x:number;y:number;z:number;tx:number;ty:number;tz:number;intensity:number;distance:number;angle:number;penumbra:number};
export type LightKey=LightValues&{frame:number};
export type SceneLight=LightValues&{id:string;name:string;kind:LightKind;enabled:boolean;color:string;shadow:boolean;keys:LightKey[];easing:'linear'|'smooth'|'hold'};
export type LightingRig={enabled:boolean;ambient:number;ambientColor:string;groundColor:string;hemisphere:number;environment:'none'|'studio'|'outdoor';reflection:number;fog:number;fogColor:string;shadowSize:256|512|1024;lights:SceneLight[]};
export type SurfaceMaterial={lit:boolean;roughness:number;metalness:number;emissive:string;emission:number;reflection:number;castShadow:boolean;receiveShadow:boolean;clearcoat:number};
const num=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const hex=(v:unknown,d:string)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
const fields:Record<keyof LightValues,[number,number,number]>={x:[-100000,100000,-200],y:[-100000,100000,300],z:[-100000,100000,900],tx:[-100000,100000,0],ty:[-100000,100000,0],tz:[-100000,100000,0],intensity:[0,100000,1.3],distance:[0,100000,0],angle:[1,89,35],penumbra:[0,1,.4]};
const values=(v:Partial<LightValues>,base?:LightValues)=>Object.fromEntries(Object.entries(fields).map(([k,[lo,hi,d]])=>[k,clamp(num(v[k as keyof LightValues],base?.[k as keyof LightValues]??d),lo,hi)])) as LightValues;
export const createLight=(id:string,kind:LightKind='directional',patch:Partial<SceneLight>={}):SceneLight=>({id,name:kind==='point'?'Point':kind==='spot'?'Spot':'Directional',kind,enabled:true,color:'#ffffff',shadow:false,keys:[],easing:'smooth',...values({intensity:kind==='directional'?1.3:50000}),...patch});
export function defaultLighting():LightingRig{return {enabled:true,ambient:1.2,ambientColor:'#ffffff',groundColor:'#777777',hemisphere:0,environment:'none',reflection:.8,fog:0,fogColor:'#181818',shadowSize:512,lights:[createLight('key','directional',{name:'Key',shadow:true})]}}
export function normalizeLighting(v:unknown):LightingRig|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<LightingRig>,d=defaultLighting(),seen=new Set<string>(),lights:SceneLight[]=[];
 if(Array.isArray(p.lights))for(const l of p.lights.slice(0,6)){if(!l||typeof l.id!=='string'||!l.id||seen.has(l.id))continue;seen.add(l.id);const base=values(l),keys=new Map<number,LightKey>();if(Array.isArray(l.keys))for(const k of l.keys.slice(0,120))if(k&&Number.isSafeInteger(k.frame)&&Math.abs(k.frame)<1e7)keys.set(k.frame,{frame:k.frame,...values(k,base)});
 lights.push({...base,id:l.id,name:typeof l.name==='string'?l.name.slice(0,60):'Light',kind:l.kind==='point'||l.kind==='spot'?l.kind:'directional',enabled:l.enabled!==false,color:hex(l.color,'#ffffff'),shadow:!!l.shadow,keys:[...keys.values()].sort((a,b)=>a.frame-b.frame),easing:l.easing==='linear'||l.easing==='hold'?l.easing:'smooth'})}
 return {...d,enabled:p.enabled!==false,ambient:clamp(num(p.ambient,d.ambient),0,5),ambientColor:hex(p.ambientColor,d.ambientColor),groundColor:hex(p.groundColor,d.groundColor),hemisphere:clamp(num(p.hemisphere,0),0,5),environment:p.environment==='studio'||p.environment==='outdoor'?p.environment:'none',reflection:clamp(num(p.reflection,.8),0,3),fog:clamp(num(p.fog,0),0,.01),fogColor:hex(p.fogColor,d.fogColor),shadowSize:p.shadowSize===256||p.shadowSize===1024?p.shadowSize:512,lights};
}
export function lightAt(l:SceneLight,f:number):LightValues{
 const k=l.keys;if(!k.length)return values(l);if(f<=k[0].frame)return values(k[0],l);if(f>=k[k.length-1].frame)return values(k[k.length-1],l);
 let i=0;while(i<k.length-2&&f>=k[i+1].frame)i++;const a=k[i],b=k[i+1],t=(f-a.frame)/(b.frame-a.frame),u=l.easing==='hold'?0:l.easing==='smooth'?t*t*(3-2*t):t;
 return values(Object.fromEntries(Object.keys(fields).map(key=>{const q=key as keyof LightValues;return [q,a[q]+(b[q]-a[q])*u]})),l);
}
export function setLightKey(l:SceneLight,frame:number,patch:Partial<LightValues>={}):SceneLight{
 if(!Number.isSafeInteger(frame))throw Error('Invalid light key frame');if(l.keys.length>=120&&!l.keys.some(k=>k.frame===frame))throw Error('Maximum 120 keys per light');
 return {...l,keys:[...l.keys.filter(k=>k.frame!==frame),{frame,...values({...lightAt(l,frame),...patch},l)}].sort((a,b)=>a.frame-b.frame)};
}
export function rigPreset(name:'studio'|'dramatic'|'outdoor'):LightingRig{
 const r=defaultLighting();
 if(name==='studio')return {...r,ambient:.45,environment:'studio',lights:[createLight('key','directional',{name:'Key',x:-500,y:450,z:800,intensity:2.2,shadow:true}),createLight('fill','directional',{name:'Fill',x:500,y:50,z:500,intensity:.8,color:'#d7e5ff'}),createLight('rim','directional',{name:'Rim',x:0,y:300,z:-500,intensity:2,color:'#fff0df'})]};
 if(name==='dramatic')return {...r,ambient:.12,environment:'studio',reflection:.4,lights:[createLight('key','spot',{name:'Spot key',x:-350,y:400,z:800,intensity:100000,angle:30,shadow:true}),createLight('rim','directional',{name:'Rim',z:-600,intensity:1.6,color:'#91bbff'})]};
 return {...r,ambient:.25,hemisphere:1.2,ambientColor:'#dceaff',groundColor:'#9b8b78',environment:'outdoor',lights:[createLight('sun','directional',{name:'Sun',x:-650,y:850,z:550,intensity:2.8,color:'#fff0d2',shadow:true})]};
}
export function normalizeSurface(v:unknown):SurfaceMaterial|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<SurfaceMaterial>;
 return {lit:p.lit!==false,roughness:clamp(num(p.roughness,.55),.04,1),metalness:clamp(num(p.metalness,.05),0,1),emissive:hex(p.emissive,'#ffffff'),emission:clamp(num(p.emission,0),0,5),reflection:clamp(num(p.reflection,1),0,3),castShadow:p.castShadow!==false,receiveShadow:p.receiveShadow!==false,clearcoat:clamp(num(p.clearcoat,0),0,1)};
}
