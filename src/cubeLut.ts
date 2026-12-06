/** Strict, bounded SDR .cube import. Red varies fastest, blue slowest. */
export type CubeLut={size:number;min:number[];max:number[];rgba:Uint8Array};
export function parseCube(text:string):CubeLut{
 if(text.length>2_000_000)throw new Error('LUT exceeds 2 MB');
 let size=0,min=[0,0,0],max=[1,1,1],rows:number[][]=[];
 const vector=(s:string[])=>{if(s.length!==3||s.some(v=>!v||!Number.isFinite(Number(v))))throw new Error('Invalid LUT triple');return s.map(Number)};
 for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const raw=line.replace(/#.*$/,'').trim();if(!raw)continue;
  const fields=raw.split(/\s+/),tag=fields.shift()!;
  if(tag==='TITLE')continue;
  if(tag==='LUT_3D_SIZE'){if(size||fields.length!==1||rows.length)throw new Error('Invalid LUT size declaration');size=Number(fields[0]);if(!Number.isInteger(size)||size<2||size>33)throw new Error('Only 2–33 point 3D LUTs supported');continue}
  if(tag==='DOMAIN_MIN'||tag==='DOMAIN_MAX'){if(rows.length)throw new Error('Domain must precede samples');if(tag==='DOMAIN_MIN')min=vector(fields);else max=vector(fields);continue}
  if(!size)throw new Error('Expected LUT_3D_SIZE');
  rows.push(vector([tag,...fields]));if(rows.length>size**3)throw new Error('Too many LUT samples');
 }
 if(!size||rows.length!==size**3||min.some((v,i)=>max[i]<=v))throw new Error('Incomplete LUT or invalid domain');
 const rgba=new Uint8Array(size**3*4);
 for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){
  const src=rows[r+g*size+b*size*size],dest=(g*size*size+b*size+r)*4;
  for(let c=0;c<3;c++)rgba[dest+c]=Math.round(Math.max(0,Math.min(1,src[c]))*255);
  rgba[dest+3]=255;
 }
 return {size,min,max,rgba};
}
