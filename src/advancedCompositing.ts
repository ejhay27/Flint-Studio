export const CHANNELS=['luminance','red','green','blue','alpha'] as const;
export type MapChannel=typeof CHANNELS[number];
export type Displacement={sourceId:string;enabled:boolean;x:number;y:number;channelX:MapChannel;channelY:MapChannel;edge:'transparent'|'clamp'|'repeat'};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function normalizeDisplacement(v:unknown):Displacement|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<Displacement>;if(typeof p.sourceId!=='string'||!p.sourceId)return;
 const n=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,-2000,2000):d;
 return {sourceId:p.sourceId,enabled:p.enabled!==false,x:n(p.x,40),y:n(p.y,40),channelX:CHANNELS.includes(p.channelX!)?p.channelX!:'red',channelY:CHANNELS.includes(p.channelY!)?p.channelY!:'green',edge:p.edge==='clamp'||p.edge==='repeat'?p.edge:'transparent'};
}
export const MATTE_TYPES=['alpha','alpha-inverted','luminance','luminance-inverted','red','red-inverted','green','green-inverted','blue','blue-inverted'] as const;
export type ChannelMatte=typeof MATTE_TYPES[number];
/** Straight RGB and alpha; color channels are weighted by coverage exactly once. */
export function matteCoverage(rgba:readonly number[],mode:ChannelMatte){const [r,g,b,a]=rgba;const code=MATTE_TYPES.indexOf(mode),channel=code>>1;const v=clamp(channel===0?a:channel===1?(.2126*r+.7152*g+.0722*b)*a:rgba[channel-2]*a,0,1);return code%2===1?1-v:v}
export const EXTRA_BLENDS=['hard-light','soft-light','color-dodge','color-burn','exclusion','subtract','divide','linear-burn'] as const;
export function extraBlend(d:number,s:number,mode:string):number{
 switch(mode){case 'hard-light':return s<=.5?2*d*s:1-2*(1-d)*(1-s);case 'soft-light':return s<=.5?d-(1-2*s)*d*(1-d):d+(2*s-1)*((d<=.25?((16*d-12)*d+4)*d:Math.sqrt(d))-d);case 'color-dodge':return d<=0?0:s>=1?1:Math.min(1,d/(1-s));case 'color-burn':return d>=1?1:s<=0?0:1-Math.min(1,(1-d)/s);case 'exclusion':return d+s-2*d*s;case 'subtract':return Math.max(0,d-s);case 'divide':return s<=0?1:Math.min(1,d/s);case 'linear-burn':return Math.max(0,d+s-1);default:return s}
}
