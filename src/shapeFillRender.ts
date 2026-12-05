import {gradientGeometry,type ShapeFill} from './shapeFill';
const tiles=new Map<string,HTMLCanvasElement>();
function patternTile(s:ShapeFill){
 const key=JSON.stringify([s.pattern,s.size,s.foreground,s.background]);const old=tiles.get(key);if(old)return old;
 const c=document.createElement('canvas'),n=s.size;c.width=c.height=n;const g=c.getContext('2d');if(!g)return null;
 g.fillStyle=s.background;g.fillRect(0,0,n,n);g.fillStyle=s.foreground;
 if(s.pattern==='checker'){g.fillRect(0,0,n/2,n/2);g.fillRect(n/2,n/2,n/2,n/2)}
 else if(s.pattern==='dots'){g.beginPath();g.arc(n/2,n/2,n/5,0,2*Math.PI);g.fill()}
 else g.fillRect(0,0,n/2,n);
 if(tiles.size>=12)tiles.delete(tiles.keys().next().value!);tiles.set(key,c);return c;
}
export function canvasShapeFill(ctx:CanvasRenderingContext2D,s:ShapeFill|undefined,base:string,w=360,h=360):string|CanvasGradient|CanvasPattern{
 if(!s||s.mode==='solid')return base;
 if(s.mode==='pattern'){const tile=patternTile(s);return tile?ctx.createPattern(tile,'repeat')||base:base}
 const p=gradientGeometry(s,w,h),g=s.mode==='linear'?ctx.createLinearGradient(p.x1,p.y1,p.x2,p.y2):ctx.createRadialGradient(p.cx,p.cy,0,p.cx,p.cy,p.r);
 for(const stop of s.stops)g.addColorStop(stop.at,stop.color);return g;
}
export function svgShapeFill(s:ShapeFill|undefined,base:string,id:string,defs:string[],esc:(v:string)=>string,w=360,h=360){
 if(!s||s.mode==='solid')return esc(base);const name='shape-fill-'+esc(id),p=gradientGeometry(s,w,h);
 if(s.mode==='pattern'){
  const n=s.size,fg=s.foreground,bg=s.background;
  const marks=s.pattern==='checker'?`<rect width="${n/2}" height="${n/2}" fill="${fg}"/><rect x="${n/2}" y="${n/2}" width="${n/2}" height="${n/2}" fill="${fg}"/>`:s.pattern==='dots'?`<circle cx="${n/2}" cy="${n/2}" r="${n/5}" fill="${fg}"/>`:`<rect width="${n/2}" height="${n}" fill="${fg}"/>`;
  defs.push(`<pattern id="${name}" patternUnits="userSpaceOnUse" width="${n}" height="${n}"><rect width="${n}" height="${n}" fill="${bg}"/>${marks}</pattern>`);
 }else{
  const stops=s.stops.map(v=>`<stop offset="${v.at}" stop-color="${v.color}"/>`).join('');
  defs.push(s.mode==='linear'?`<linearGradient id="${name}" gradientUnits="userSpaceOnUse" x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}">${stops}</linearGradient>`:`<radialGradient id="${name}" gradientUnits="userSpaceOnUse" cx="${p.cx}" cy="${p.cy}" r="${p.r}">${stops}</radialGradient>`);
 }
 return 'url(#'+name+')';
}
