/** Deterministic shutter sampling and bounded linear-light premultiplied accumulation. */
export type MotionBlurSettings={shutterAngle:number;shutterSamples:number};
export type PixelFrame={data:Uint8Array;width:number;height:number};
export type TemporalSink={add(frame:PixelFrame):void;finish():PixelFrame;dispose?():void};
export function normalizeShutter(angle:unknown,samples:unknown):MotionBlurSettings{
 const a=typeof angle==='number'&&Number.isFinite(angle)?angle:0;
 const s=typeof samples==='number'&&Number.isFinite(samples)?samples:4;
 return {shutterAngle:Math.max(0,Math.min(360,a)),shutterSamples:Math.max(2,Math.min(8,Math.round(s)))};
}
export function shutterFrames(frame:number,compFps:number,outFps:number,start:number,end:number,settings:MotionBlurSettings):number[]{
 const {shutterAngle,shutterSamples}=normalizeShutter(settings.shutterAngle,settings.shutterSamples);
 if(!shutterAngle)return [frame];
 const span=compFps/outFps*shutterAngle/360;
 // Box shutter centered on the nominal output timestamp. No samples outside the requested range.
 return Array.from({length:shutterSamples},(_,i)=>Math.max(start,Math.min(end,frame+span*((i+.5)/shutterSamples-.5))));
}
const toLinear=Uint16Array.from({length:256},(_,i)=>Math.round(4095*(i/255<=.04045?i/255/12.92:((i/255+.055)/1.055)**2.4)));
const toSrgb=Uint8Array.from({length:4096},(_,i)=>Math.round(255*(i/4095<=.0031308?12.92*i/4095:1.055*(i/4095)**(1/2.4)-.055)));
/** 8 bytes/pixel, at most 8 samples; no retained array of rendered frames. */
export class TemporalAccumulator{
 private sum:Uint16Array;private count=0;
 constructor(readonly width:number,readonly height:number){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>4096*4096)throw Error('Invalid temporal frame dimensions');
  this.sum=new Uint16Array(width*height*4);
 }
 add(frame:PixelFrame){
  if(this.count>=8||frame.width!==this.width||frame.height!==this.height||frame.data.length!==this.sum.length)throw Error('Invalid temporal sample');
  const d=frame.data,a=this.sum;
  for(let i=0;i<d.length;i+=4){const alpha=d[i+3];a[i+3]+=alpha;for(let c=0;c<3;c++)a[i+c]+=Math.round(toLinear[d[i+c]]*alpha/255)}
  this.count++;
 }
 finish():PixelFrame{
  if(!this.count)throw Error('No temporal samples');
  const data=new Uint8Array(this.sum.length);
  for(let i=0;i<data.length;i+=4){const alpha=this.sum[i+3];data[i+3]=Math.round(alpha/this.count);if(alpha)for(let c=0;c<3;c++)data[i+c]=toSrgb[Math.min(4095,Math.round(this.sum[i+c]*255/alpha))]}
  return {data,width:this.width,height:this.height};
 }
}
export async function renderShutterFrame(frames:number[],render:(frame:number)=>Promise<PixelFrame>,aborted:()=>boolean=()=>false,factory?:(w:number,h:number)=>TemporalSink):Promise<PixelFrame>{
 if(!frames.length||frames.length>8)throw Error('Invalid shutter sample count');
 if(aborted())throw Error('Export cancelled');
 if(frames.length===1)return render(frames[0]);
 let acc:TemporalSink|undefined;
 try{for(const frame of frames){if(aborted())throw Error('Export cancelled');const px=await render(frame);acc??=factory?factory(px.width,px.height):new TemporalAccumulator(px.width,px.height);acc.add(px)}
 if(aborted())throw Error('Export cancelled');
 return acc!.finish();}finally{acc?.dispose?.()}
}
export type DepthOfField={focusDistance:number;focusRange:number;blurRadius:number};
export function normalizeDof(value:Partial<DepthOfField>|undefined):DepthOfField|undefined{
 if(!value)return;
 const n=(v:unknown,f:number)=>typeof v==='number'&&Number.isFinite(v)?v:f;
 return {focusDistance:Math.max(.1,Math.min(50000,n(value.focusDistance,1300))),focusRange:Math.max(1,Math.min(50000,n(value.focusRange,500))),blurRadius:Math.max(0,Math.min(32,n(value.blurRadius,0)))};
}
export function circleOfConfusion(depth:number,dof:DepthOfField){return Math.min(1,Math.abs(depth-dof.focusDistance)/dof.focusRange)*dof.blurRadius}
