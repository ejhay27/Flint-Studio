export type FillStop={at:number;color:string};
export type ShapeFill={mode:'solid'|'linear'|'radial'|'pattern';stops:FillStop[];angle:number;centerX:number;centerY:number;radius:number;pattern:'checker'|'dots'|'stripes';size:number;foreground:string;background:string};
export const MAX_FILL_STOPS=8;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const number=(v:unknown,d:number)=>typeof v==='number'&&Number.isFinite(v)?v:d;
const color=(v:unknown,d:string)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
export function defaultShapeFill(base='#ffffff'):ShapeFill{return {mode:'solid',stops:[{at:0,color:color(base,'#ffffff')},{at:1,color:'#739cff'}],angle:0,centerX:0,centerY:0,radius:100,pattern:'checker',size:24,foreground:color(base,'#ffffff'),background:'#232832'}}
export function normalizeShapeFill(v:unknown,base='#ffffff'):ShapeFill|undefined{
 if(!v||typeof v!=='object')return undefined;
 const p=v as Partial<ShapeFill>,d=defaultShapeFill(base);
 const stops=Array.isArray(p.stops)?p.stops.slice(0,MAX_FILL_STOPS).filter(s=>s&&Number.isFinite(s.at)).map(s=>({at:clamp(s.at,0,1),color:color(s.color,d.foreground)})).sort((a,b)=>a.at-b.at):d.stops;
 return {...d,mode:p.mode==='linear'||p.mode==='radial'||p.mode==='pattern'?p.mode:'solid',stops:stops.length>=2?stops:d.stops,angle:clamp(number(p.angle,0),-36000,36000),centerX:clamp(number(p.centerX,0),-100,100),centerY:clamp(number(p.centerY,0),-100,100),radius:clamp(number(p.radius,100),1,300),pattern:p.pattern==='dots'||p.pattern==='stripes'?p.pattern:'checker',size:clamp(Math.round(number(p.size,24)),4,128),foreground:color(p.foreground,d.foreground),background:color(p.background,d.background)};
}
export const cornerRoundness=(v:unknown)=>clamp(number(v,24),0,100);
export function gradientGeometry(s:ShapeFill,w:number,h:number){
 const angle=s.angle*Math.PI/180,x=Math.cos(angle),y=Math.sin(angle),extent=(Math.abs(x)*w+Math.abs(y)*h)/2;
 return {x1:-x*extent,y1:-y*extent,x2:x*extent,y2:y*extent,cx:s.centerX*w/200,cy:s.centerY*h/200,r:Math.max(.01,Math.max(w,h)*s.radius/200)};
}
