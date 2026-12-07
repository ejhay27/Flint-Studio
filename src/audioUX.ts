export function waveformWindow(peaks:number[],sourceSeconds:number,offsetFrames:number,duration:number,fps:number,buckets=100){
 if(!peaks.length||sourceSeconds<=0||duration<=0||fps<=0)return [];
 const n=Math.max(1,Math.min(256,Math.round(buckets)));
 return Array.from({length:n},(_,i)=>{
  const lo=(offsetFrames+duration*i/n)/fps/sourceSeconds*peaks.length;
  const hi=(offsetFrames+duration*(i+1)/n)/fps/sourceSeconds*peaks.length;
  let v=0;
  for(let j=Math.max(0,Math.floor(lo));j<Math.min(peaks.length,Math.ceil(hi));j++)v=Math.max(v,Number.isFinite(peaks[j])?Math.min(1,Math.max(0,peaks[j])):0);
  return v;
 });
}
