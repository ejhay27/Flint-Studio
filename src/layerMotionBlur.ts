export type LayerBlur={enabled:boolean;mode:'motion'|'directional'|'rotation';angle:number;phase:number;samples:number;distance:number;direction:number;rotation:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const num=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
export const defaultLayerBlur=():LayerBlur=>({enabled:true,mode:'motion',angle:180,phase:0,samples:4,distance:40,direction:0,rotation:30});
export function normalizeLayerBlur(v:unknown):LayerBlur|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<LayerBlur>;
 return {enabled:p.enabled!==false,mode:p.mode==='directional'||p.mode==='rotation'?p.mode:'motion',angle:clamp(num(p.angle,180),0,360),phase:clamp(num(p.phase,0),-180,180),samples:clamp(Math.round(num(p.samples,4)),2,8),distance:clamp(num(p.distance,40),0,1000),direction:clamp(num(p.direction,0),-36000,36000),rotation:clamp(num(p.rotation,30),-720,720)};
}
export function layerShutterOffsets(p:LayerBlur,preview=false):number[]{
 if(!p.enabled||p.angle<=0)return [0];
 const n=preview?Math.min(4,p.samples):p.samples,span=p.angle/360,center=p.phase/360;
 return Array.from({length:n},(_,i)=>center+span*((i+.5)/n-.5));
}
export function directionalOffset(p:LayerBlur,t:number){const a=p.direction*Math.PI/180;return {x:Math.cos(a)*p.distance*t,y:Math.sin(a)*p.distance*t,rotation:p.rotation*t}}
