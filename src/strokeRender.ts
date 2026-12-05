import type {Layer} from './workspace';
import {strokeAt,gradientEndpoints} from './strokeStyle';
export function paintVectorStroke(ctx:CanvasRenderingContext2D,path:Path2D,l:Layer,frame:number){
 const s=l.strokeStyle,pose=s?strokeAt(s,frame):{width:l.strokeWidth||0,dashOffset:0};
 if(pose.width<=0)return;
 ctx.save();try{
  ctx.lineWidth=pose.width;ctx.lineCap=s?.cap||'butt';ctx.lineJoin=s?.join||'miter';ctx.miterLimit=s?.miterLimit||10;ctx.setLineDash(s?.dash||[]);ctx.lineDashOffset=pose.dashOffset;
  if(s?.paint==='linear'){const p=gradientEndpoints(s.angle),g=ctx.createLinearGradient(p.x1,p.y1,p.x2,p.y2);g.addColorStop(0,s.colorA);g.addColorStop(1,s.colorB);ctx.strokeStyle=g}
  else ctx.strokeStyle=l.strokeColor||'#fff';
  ctx.stroke(path);
 }finally{ctx.restore()}
}
export function vectorStrokeSvg(l:Layer,frame:number,defs:string[],esc:(s:string)=>string):string{
 const s=l.strokeStyle,v=s?strokeAt(s,frame):{width:l.strokeWidth||0,dashOffset:0};
 if(v.width<=0)return '';
 let paint=esc(l.strokeColor||'#fff');
 if(s?.paint==='linear'){const id='stroke-gradient-'+esc(l.id),p=gradientEndpoints(s.angle);defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}"><stop offset="0" stop-color="${s.colorA}"/><stop offset="1" stop-color="${s.colorB}"/></linearGradient>`);paint='url(#'+id+')'}
 return ` stroke="${paint}" stroke-width="${v.width}"`+(s?` stroke-linecap="${s.cap}" stroke-linejoin="${s.join}" stroke-miterlimit="${s.miterLimit}"${s.dash.length?` stroke-dasharray="${s.dash.join(' ')}" stroke-dashoffset="${v.dashOffset}"`:''}`:'');
}
