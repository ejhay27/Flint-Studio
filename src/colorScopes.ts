/** Bounded preview analysis in display-referred RGB. Transparent pixels are omitted. */
export function analyzeScopes(rgba:Uint8ClampedArray|Uint8Array,width:number,height:number){
 const histogram=[new Uint32Array(64),new Uint32Array(64),new Uint32Array(64)],wave=new Uint32Array(64*64),vector=new Uint32Array(64*64);
 let count=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;if(rgba[i+3]===0)continue;
  const r=rgba[i]/255,g=rgba[i+1]/255,b=rgba[i+2]/255,l=.2126*r+.7152*g+.0722*b;
  [r,g,b].forEach((v,c)=>histogram[c][Math.min(63,Math.floor(v*64))]++);
  const xx=Math.min(63,Math.floor(x*64/width)),yy=Math.min(63,Math.floor((1-l)*64));wave[yy*64+xx]++;
  const cb=(b-l)/1.8556,cr=(r-l)/1.5748;
  const vx=Math.max(0,Math.min(63,Math.round((cb+.5)*63))),vy=Math.max(0,Math.min(63,Math.round((.5-cr)*63)));vector[vy*64+vx]++;count++;
 }
 return {histogram,wave,vector,count};
}
