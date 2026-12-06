/** Timeline ruler: choose a legible interval at the current pixels-per-frame. */
export function rulerStep(fps:number,px:number,minPixels=72){
 const target=minPixels/Math.max(.01,px);
 const candidates=[1,2,5,10,15,Math.round(fps/2),fps,fps*2,fps*5,fps*10,fps*15,fps*30,fps*60,fps*120,fps*300].filter(x=>x>=1).sort((a,b)=>a-b);
 return candidates.find(x=>x>=target)||Math.ceil(target/fps)*fps;
}
export function visibleRulerTicks(total:number,fps:number,px:number,left:number,width:number){
 const step=rulerStep(fps,px),first=Math.max(0,Math.floor((left-40)/px/step)*step),last=Math.min(total,Math.ceil((left+width+40)/px/step)*step);
 const ticks:{frame:number;label:string}[]=[];
 for(let frame=first;frame<=last&&ticks.length<512;frame+=step){
  const seconds=Math.floor(frame/fps),f=frame%fps;
  const label=step<fps?seconds+'s '+f+'f':seconds>=60?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):seconds+'s';
  ticks.push({frame,label});
 }
 return ticks;
}
/** Move one key without crossing neighbors or creating duplicate frames. */
export function boundedKeyFrame(frames:number[],index:number,requested:number,start:number,end:number){
 const lo=Math.max(start,index>0?frames[index-1]+1:start),hi=Math.min(end,index<frames.length-1?frames[index+1]-1:end);
 return lo<=hi?Math.max(lo,Math.min(hi,Math.round(requested))):frames[index];
}
export function graphValue(property:string,value:number){
 if(property==='opacity')return Math.max(0,Math.min(1,value));
 if(property==='scale'||property==='zoom')return Math.max(.001,value);
 if(property==='fov')return Math.max(1,Math.min(179,value));
 return value;
}
