export const AUDIO_BUSES=['dialogue','music','effects'] as const;
export type AudioBus=typeof AUDIO_BUSES[number];
export type AudioRack={enabled:boolean;highpass:number;low:number;lowMid:number;highMid:number;high:number;lowHz?:number;lowMidHz?:number;highMidHz?:number;highHz?:number;lowMidQ?:number;highMidQ?:number;compressor:boolean;threshold:number;ratio:number;attack:number;release:number;makeup:number;reverb:number;decay:number};
export type AudioMix={master:number;dialogue:number;music:number;effects:number;limiter:boolean};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const n=(v:unknown,d:number,a:number,b:number)=>clamp(typeof v==='number'&&Number.isFinite(v)?v:d,a,b);
export const defaultRack=():AudioRack=>({enabled:true,highpass:20,low:0,lowMid:0,highMid:0,high:0,lowHz:120,lowMidHz:400,highMidHz:2500,highHz:8000,lowMidQ:.85,highMidQ:.85,compressor:false,threshold:-18,ratio:3,attack:15,release:180,makeup:0,reverb:0,decay:.8});
export const defaultMix=():AudioMix=>({master:1,dialogue:1,music:1,effects:1,limiter:false});
export function normalizeRack(v:unknown):AudioRack|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<AudioRack>;
 return {enabled:p.enabled!==false,highpass:n(p.highpass,20,20,500),low:n(p.low,0,-18,18),lowMid:n(p.lowMid,0,-18,18),highMid:n(p.highMid,0,-18,18),high:n(p.high,0,-18,18),lowHz:n(p.lowHz,120,30,500),lowMidHz:n(p.lowMidHz,400,80,2500),highMidHz:n(p.highMidHz,2500,400,10000),highHz:n(p.highHz,8000,2000,18000),lowMidQ:n(p.lowMidQ,.85,.2,8),highMidQ:n(p.highMidQ,.85,.2,8),compressor:!!p.compressor,threshold:n(p.threshold,-18,-60,0),ratio:n(p.ratio,3,1,20),attack:n(p.attack,15,1,100),release:n(p.release,180,20,800),makeup:n(p.makeup,0,-12,12),reverb:n(p.reverb,0,0,.7),decay:n(p.decay,.8,.2,1.5)};
}
export function normalizeMix(v:unknown):AudioMix|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<AudioMix>;return {master:n(p.master,1,0,1.5),dialogue:n(p.dialogue,1,0,1.5),music:n(p.music,1,0,1.5),effects:n(p.effects,1,0,1.5),limiter:!!p.limiter};
}
export function rackPreset(kind:'voice'|'music'|'space'):AudioRack{
 return {...defaultRack(),...(kind==='voice'?{highpass:85,low:-2,lowMid:-3,highMid:3,high:1,compressor:true,threshold:-20,ratio:3,makeup:2}:kind==='music'?{low:2,high:2,compressor:true,threshold:-12,ratio:2,attack:30}: {reverb:.3,decay:1.3,high:-2})};
}
export function impulseSample(index:number,channel:number,length:number):number{
 let x=(Math.imul(index+1,0x9e3779b1)^Math.imul(channel+1,0x85ebca6b))>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);const noise=((x^(x>>>16))>>>0)/4294967296*2-1;
 return noise*Math.pow(Math.max(0,1-index/Math.max(1,length-1)),3);
}
export const dbGain=(db:number)=>Math.pow(10,db/20);

export type EqBand={type:BiquadFilterType;frequency:number;gain:number;Q:number};
export function eqBands(input:AudioRack|undefined,sampleRate:number):EqBand[]{
 const p=normalizeRack(input);if(!p?.enabled)return [];
 const limit=(f:number)=>Math.min(f,sampleRate*.45),bands:EqBand[]=[];
 if(p.highpass>20)bands.push({type:'highpass',frequency:limit(p.highpass),gain:0,Q:.707});
 const rows:EqBand[]=[{type:'lowshelf',frequency:limit(p.lowHz!),gain:p.low,Q:.85},{type:'peaking',frequency:limit(p.lowMidHz!),gain:p.lowMid,Q:p.lowMidQ!},{type:'peaking',frequency:limit(p.highMidHz!),gain:p.highMid,Q:p.highMidQ!},{type:'highshelf',frequency:limit(p.highHz!),gain:p.high,Q:.85}];
 return [...bands,...rows.filter(b=>b.gain!==0)];
}
