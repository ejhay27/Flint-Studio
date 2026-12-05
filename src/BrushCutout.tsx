import React,{useEffect,useRef,useState} from 'react';
import {Eraser,Paintbrush,Hand,Undo2,Redo2,Minus,Plus,Check} from 'lucide-react';
import {type Mask,rasterizeMasks} from './masking';
import {BRUSH_LIMITS,type BrushStroke} from './brushMask';
import './brushCutout.css';

type Props={
 name:string;width:number;height:number;mask:Mask;frame:number;
 source:()=>HTMLCanvasElement|null;canUndo:boolean;canRedo:boolean;
 onDraft:(stroke:BrushStroke|null)=>void;onStroke:(stroke:BrushStroke)=>void;
 onChange:(patch:Partial<Mask>)=>void;onUndo:()=>void;onRedo:()=>void;onClose:()=>void;
};
/** A dedicated working surface, not another reduced phone Inspector.
 * Pointer drafts stay outside the saved document; a release commits one stroke. */
export function BrushCutout(p:Props){
 const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null),scroller=useRef<HTMLDivElement>(null);
 const latest=useRef(p);latest.current=p;
 const[tool,setTool]=useState<'erase'|'restore'|'pan'>('erase'),[size,setSize]=useState(Math.max(4,Math.round(p.width*.07))),[hardness,setHardness]=useState(.9),[zoom,setZoom]=useState(1),[view,setView]=useState<'image'|'mask'>('image'),[painting,setPainting]=useState(false);
 const session=useRef<{pointer:number;stroke:BrushStroke;budget:number;pan?:{x:number;y:number;left:number;top:number}}|null>(null);
 const pointers=useRef(new Set<number>()),blocked=useRef(false),cursor=useRef<HTMLDivElement>(null);
 const[fit,setFit]=useState({width:1,height:1});
 const pointsLeft=BRUSH_LIMITS.totalPoints-(p.mask.brush?.strokes.reduce((n,s)=>n+s.points.length,0)||0);
 const atLimit=!painting&&((p.mask.brush?.strokes.length||0)>=BRUSH_LIMITS.strokes||pointsLeft<2);
 useEffect(()=>{
  const el=scroller.current!;
  const measure=()=>{const width=Math.max(1,Math.min(el.clientWidth,el.clientHeight*p.width/p.height));setFit({width,height:width*p.height/p.width});cancel()};
  const observer=new ResizeObserver(measure);observer.observe(el);measure();return()=>observer.disconnect();
 },[p.width,p.height]);
 const cancel=()=>{session.current=null;setPainting(false);latest.current.onDraft(null)};
 useEffect(()=>{
  const el=dialog.current!,opener=document.activeElement as HTMLElement|null;
  el.showModal();
  return()=>{
   latest.current.onDraft(null);el.close();
   if(opener?.isConnected&&!opener.matches(':disabled'))opener.focus();
   else (document.querySelector<HTMLElement>('#inspector-panel [aria-label="Toggle layer lock"]')||document.querySelector<HTMLElement>('#inspector-panel button:not(:disabled)'))?.focus();
  };
 },[]);
 useEffect(()=>{
  // Copy only the production render. This loop exists only while the editor is open.
  if(view!=='image')return;
  let id=0;
  const tick=()=>{
   const c=canvas.current,src=latest.current.source();
   if(c&&src&&src.width&&src.height){const ctx=c.getContext('2d');ctx?.clearRect(0,0,c.width,c.height);ctx?.drawImage(src,0,0,c.width,c.height)}
   id=requestAnimationFrame(tick);
  };tick();return()=>cancelAnimationFrame(id);
 },[view]);
 useEffect(()=>{
  if(view!=='mask'||!canvas.current)return;
  const c=canvas.current,ctx=c.getContext('2d')!;
  const alpha=rasterizeMasks([{...p.mask,mode:'add'}],{width:p.width,height:p.height,frame:p.frame,scale:Math.min(1,960/p.width)});
  ctx.clearRect(0,0,c.width,c.height);if(alpha)ctx.drawImage(alpha,0,0,c.width,c.height);
 },[view,p.mask,p.width,p.height,p.frame]);
 const point=(e:React.PointerEvent)=>{
  const r=canvas.current!.getBoundingClientRect();
  return{x:Math.max(0,Math.min(p.width,(e.clientX-r.left)/r.width*p.width)),y:Math.max(0,Math.min(p.height,(e.clientY-r.top)/r.height*p.height))};
 };
 const hover=(e:React.PointerEvent)=>{
  const c=cursor.current;if(!c)return;
  const r=e.currentTarget.getBoundingClientRect(),cr=canvas.current!.getBoundingClientRect(),d=size*cr.width/p.width;
  c.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left}px;top:${e.clientY-r.top}px;display:${tool==='pan'?'none':'block'}`;
 };
 const down=(e:React.PointerEvent<HTMLCanvasElement>)=>{
  if(e.button!==0)return;
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);pointers.current.add(e.pointerId);
  if(pointers.current.size>1){blocked.current=true;cancel();return}
  if(blocked.current)return;
  if(tool==='pan'){session.current={pointer:e.pointerId,budget:pointsLeft,stroke:{mode:'erase',size,hardness,points:[]},pan:{x:e.clientX,y:e.clientY,left:scroller.current!.scrollLeft,top:scroller.current!.scrollTop}};return}
  // Imports and UI use the same public limits. Never silently discard older edits.
  if(atLimit)return;
  const stroke:BrushStroke={mode:tool,size,hardness,points:[point(e)]};
  session.current={pointer:e.pointerId,stroke,budget:pointsLeft};setPainting(true);p.onDraft(stroke);
 };
 const move=(e:React.PointerEvent<HTMLCanvasElement>)=>{
  hover(e);const s=session.current;if(!s||s.pointer!==e.pointerId||blocked.current)return;
  if(s.pan){scroller.current!.scrollLeft=s.pan.left+s.pan.x-e.clientX;scroller.current!.scrollTop=s.pan.top+s.pan.y-e.clientY;return}
  const q=point(e),last=s.stroke.points[s.stroke.points.length-1];
  if(Math.hypot(q.x-last.x,q.y-last.y)<Math.max(.5,size/12))return;
  // Resample long gestures uniformly rather than truncating their final segment.
  let points=[...s.stroke.points,q];if(points.length>=Math.min(2048,s.budget))points=points.filter((_,i)=>i%2===0||i===points.length-1);
  if(points.length>=s.budget)points=[points[0],points[points.length-1]];
  s.stroke={...s.stroke,points};p.onDraft(s.stroke);
 };
 const finish=(e:React.PointerEvent<HTMLCanvasElement>,commit:boolean)=>{
  const s=session.current;
  if(s?.pointer===e.pointerId){session.current=null;setPainting(false);p.onDraft(null);if(commit&&!s.pan&&!blocked.current){const points=[...s.stroke.points,point(e)];if(points.length>s.budget)points.splice(points.length-2,1);p.onStroke({...s.stroke,points})}}
  pointers.current.delete(e.pointerId);if(!pointers.current.size)blocked.current=false;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 };
 const history=(redo=false)=>{cancel();redo?p.onRedo():p.onUndo()};
 const changeZoom=(v:number)=>{cancel();setZoom(Math.max(1,Math.min(4,v)))};
 return <dialog ref={dialog} className="brush-cutout" aria-labelledby="cutout-title"
  onCancel={e=>{e.preventDefault();if(session.current)cancel();else p.onClose()}}
  onKeyDown={e=>{
   e.stopPropagation();
   if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();if(session.current)cancel();else history(e.shiftKey||e.key.toLowerCase()==='y')}
  }}>
  <header><div><h2 id="cutout-title">Manual cutout</h2><span>{p.name}</span></div><button aria-label="Undo cutout edit" disabled={!p.canUndo||painting} onClick={()=>history()}><Undo2 size={17}/></button><button aria-label="Redo cutout edit" disabled={!p.canRedo||painting} onClick={()=>history(true)}><Redo2 size={17}/></button><button className="cutout-done" onClick={()=>{cancel();p.onClose()}}><Check size={16}/>Done</button></header>
  <div className="cutout-tools" role="toolbar" aria-label="Cutout tools">
   <div>{([['erase','Erase',Eraser],['restore','Restore',Paintbrush],['pan','Pan',Hand]] as const).map(([id,label,Icon])=><button key={id} disabled={atLimit&&id!=='pan'} aria-pressed={tool===id} onClick={()=>{cancel();setTool(id)}}><Icon size={16}/>{label}</button>)}</div>
   <label className="cutout-view"><select aria-label="Cutout view" value={view} onChange={e=>setView(e.target.value as typeof view)}><option value="image">Image</option><option value="mask">Mask</option></select></label>
  </div>
  <div className="cutout-stage" ref={scroller}>
   <div className="cutout-zoom-space" style={{width:fit.width*zoom,height:fit.height*zoom}}>
    <div className={'cutout-canvas-wrap '+(view==='mask'?'mask-view':'')} style={{width:fit.width*zoom,height:fit.height*zoom}}>
     <canvas ref={canvas} aria-label="Cutout painting surface" width={Math.min(960,p.width)} height={Math.round(Math.min(960,p.width)*p.height/p.width)}
      style={{cursor:tool==='pan'?'grab':'crosshair'}} onContextMenu={e=>e.preventDefault()}
      onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)}
      onLostPointerCapture={e=>{if(session.current?.pointer===e.pointerId)finish(e,false)}}
      onPointerLeave={()=>{if(cursor.current)cursor.current.style.display='none'}}/>
     <div ref={cursor} className="cutout-cursor" aria-hidden="true"/>
    </div>
   </div>
  </div>
  <div className="cutout-viewbar"><span aria-live="polite">{p.mask.brush?.strokes.length||0} strokes{atLimit?' · limit reached; undo or reset to continue':''}</span><button aria-label="Zoom cutout out" disabled={zoom===1} onClick={()=>changeZoom(zoom-.5)}><Minus size={15}/></button><button aria-label="Fit cutout view" onClick={()=>changeZoom(1)}>{Math.round(zoom*100)}%</button><button aria-label="Zoom cutout in" disabled={zoom===4} onClick={()=>changeZoom(zoom+.5)}><Plus size={15}/></button></div>
  <footer><div className="cutout-fields">
   <label>Brush size <output>{size} px</output><input aria-label="Brush size" type="range" min="1" max={Math.min(BRUSH_LIMITS.size,Math.max(p.width,p.height))} value={size} onChange={e=>setSize(+e.target.value)}/></label>
   <label>Hardness <output>{Math.round(hardness*100)}%</output><input aria-label="Brush hardness" type="range" min="0" max="1" step=".05" value={hardness} onChange={e=>setHardness(+e.target.value)}/></label>
   <label>Feather <output>{p.mask.featherX} px</output><input aria-label="Cutout feather" type="range" min="0" max="40" value={p.mask.featherX} onChange={e=>p.onChange({featherX:+e.target.value,featherY:+e.target.value})}/></label>
   <label>Edge <output>{p.mask.expansion} px</output><input aria-label="Cutout edge" type="range" min="-20" max="20" value={p.mask.expansion} onChange={e=>p.onChange({expansion:+e.target.value})}/></label>
  </div><div className="cutout-actions"><button onClick={()=>p.onChange({brush:{base:0,strokes:[]}})}>Hide all</button><button onClick={()=>p.onChange({brush:{base:1,strokes:[]},featherX:0,featherY:0,expansion:0})}>Reset cutout</button><span>Edits stay reversible. No source pixels are changed.</span></div></footer>
 </dialog>;
}
