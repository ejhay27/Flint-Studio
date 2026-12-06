import {useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {trimLayer} from './timelineEdits';
import type {Layer, Project} from './workspace';

const clampZoom = (n:number) => Math.max(.4, Math.min(4, n));
type Point = {x:number;y:number};
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);

/** One activation per touch release, including immediately after a captured drag.
 * Pointer chrome must not depend on a browser's delayed compatibility click.
 * Mouse, keyboard, native fields and transition drag handles remain native. */
export function usePhoneTapActivation(enabled:boolean) {
  const pending=useRef<{id:number;node:HTMLElement;x:number;y:number}|null>(null);
  const consumed=useRef<{id:number;at:number}|null>(null);
  useEffect(()=>{pending.current=null;consumed.current=null},[enabled]);
  return {
    onPointerDownCapture:(e:ReactPointerEvent<HTMLDivElement>)=>{
      if(!enabled||e.pointerType!=='touch')return;
      consumed.current=null;
      const node=(e.target as HTMLElement).closest<HTMLElement>('button,summary');
      pending.current=e.isPrimary&&node&&!node.matches(':disabled,.transition-indicator')?
        {id:e.pointerId,node,x:e.clientX,y:e.clientY}:null;
    },
    onPointerMoveCapture:(e:ReactPointerEvent<HTMLDivElement>)=>{
      const p=pending.current;
      if(p&&p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)pending.current=null;
    },
    onPointerCancelCapture:()=>{pending.current=null},
    onPointerUpCapture:(e:ReactPointerEvent<HTMLDivElement>)=>{
      const p=pending.current;pending.current=null;
      if(!p||p.id!==e.pointerId||!p.node.isConnected||!p.node.contains(e.target as Node))return;
      consumed.current={id:e.pointerId,at:Date.now()};
      p.node.click();
    },
    onClickCapture:(e:React.MouseEvent<HTMLDivElement>)=>{
      const c=consumed.current,n=e.nativeEvent as MouseEvent&{pointerType?:string;pointerId?:number};
      // Opening a sheet can retarget the native click to its scrim. A busy
      // renderer can delay that click arbitrarily: pointer identity, not elapsed
      // wall time, owns modern compatibility clicks. Keep the bounded fallback
      // only for older browsers that don't expose a click pointerId.
      if(c&&n.isTrusted&&n.detail>0&&n.pointerType!=='mouse'&&
        (n.pointerId===undefined?Date.now()-c.at<700:n.pointerId===c.id)){
        e.preventDefault();e.stopPropagation();
      }
    },
  };
}

/** Phone touch owns intent; mouse/pen keep the existing precision handlers.
 * Edits commit once on release. Cancellation, a second finger or scrolling never
 * creates history. No document listeners or detached gesture timers survive. */
export function usePhoneTimeline(options:{
  enabled:boolean; project:Project; selected:string; zoom:number;
  setZoom:(n:number)=>void; select:(id:string)=>void; seek:(frame:number)=>void;
  edit:(id:string,patch:Partial<Layer>)=>void; inspect:()=>void;
  snap:(frame:number)=>number;
  snapMove?:(id:string,frame:number)=>number;
  transition:(uid:string,duration?:number)=>void;
}) {
  const latest=useRef(options);latest.current=options;
  const points=useRef(new Map<number,Point>());
  const gesture=useRef<{
    x:number;y:number;scrollX:number;scrollY:number;id?:string;
    start:number;duration:number;mode:'pending'|'pan'|'move'|'trim'|'pinch'|'menu'|'transition';
    handle:boolean;head:boolean;selected:boolean;zoom:number;distance:number;anchor:number;
    node?:HTMLElement;left:string;width:string;patch?:Partial<Layer>;
    transitionUid?:string;transitionStart?:number;transitionDuration?:number;transitionMax?:number;
  }|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const zoomRaf=useRef(0);
  const pendingZoom=useRef<{el:HTMLDivElement;zoom:number;left:number}|null>(null);
  const anchorAfterLayout=useRef<{el:HTMLDivElement;zoom:number;left:number}|null>(null);
  const cancelZoom=()=>{cancelAnimationFrame(zoomRaf.current);zoomRaf.current=0;pendingZoom.current=null;anchorAfterLayout.current=null};
  useLayoutEffect(()=>{const p=anchorAfterLayout.current;if(p&&p.zoom===options.zoom){anchorAfterLayout.current=null;if(p.el.isConnected)p.el.scrollLeft=p.left}},[options.zoom]);
  const clearTimer=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null};
  const resetVisual=()=>{const g=gesture.current;if(g?.node){g.node.style.left=g.left;g.node.style.width=g.width}};
  useEffect(()=>()=>{clearTimer();cancelZoom();resetVisual();points.current.clear()},[]);
  useEffect(()=>{clearTimer();cancelZoom();resetVisual();gesture.current=null;points.current.clear()},[options.enabled]);
  useEffect(()=>{const cancel=()=>{clearTimer();cancelZoom();resetVisual();gesture.current=null;points.current.clear()};const hidden=()=>{if(document.hidden)cancel()};window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',hidden);return()=>{window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',hidden)}},[]);
  const handle=(e:ReactPointerEvent<HTMLDivElement>,phase:'down'|'move'|'up'|'cancel')=>{
    if(!latest.current.enabled||e.pointerType!=='touch')return;
    e.stopPropagation(); // CSS touch-action owns native pan/zoom, not click cancellation.
    const el=e.currentTarget,o=latest.current,px=4*o.zoom;
    if(phase==='down'){
      if(points.current.size>=2){clearTimer();cancelZoom();resetVisual();gesture.current=null;points.current.clear();return}
      points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      el.setPointerCapture(e.pointerId);
      if(points.current.size===1){
        const node=(e.target as HTMLElement).closest<HTMLElement>('.clip-block');
        const layer=o.project.layers.find(l=>l.id===node?.dataset.layerId);
        const indicator=(e.target as HTMLElement).closest<HTMLElement>('.transition-indicator');
        const t=o.project.transitions?.find(t=>t.uid===indicator?.dataset.transitionId);
        const from=o.project.layers.find(l=>l.id===t?.from),to=o.project.layers.find(l=>l.id===t?.to);
        gesture.current={x:e.clientX,y:e.clientY,scrollX:el.scrollLeft,scrollY:el.scrollTop,
          id:layer?.id,start:layer?.start||0,duration:layer?.duration||1,mode:'pending',
          handle:!!(e.target as HTMLElement).closest('.clip-handle,.clip-start-handle'),head:!!(e.target as HTMLElement).closest('.clip-start-handle'),selected:layer?.id===o.selected&&!layer?.locked,
          zoom:o.zoom,distance:0,anchor:0,node:node||undefined,left:node?.style.left||'',width:node?.style.width||'',
          transitionUid:t?.uid,transitionStart:t?.duration,transitionMax:from&&to?Math.max(1,Math.min(from.start+from.duration-to.start,to.duration)):t?.duration};
        if(layer&&!t)timer.current=setTimeout(()=>{
          if(gesture.current?.mode==='pending'){gesture.current.mode='menu';o.select(layer.id);o.inspect()}
          clearTimer();
        },500);
      }else if(points.current.size===2){
        clearTimer();resetVisual();
        const g=gesture.current;if(!g)return;
        g.node=undefined; // Pinch rerenders width; never restore the old DOM width on release.
        const [a,b]=[...points.current.values()],r=el.getBoundingClientRect();
        g.mode='pinch';g.patch=undefined;g.zoom=o.zoom;g.distance=distance(a,b);
        g.anchor=(el.scrollLeft+(a.x+b.x)/2-r.left)/(4*o.zoom);
      }
      return;
    }
    const g=gesture.current;if(!g||!points.current.has(e.pointerId))return;
    if(phase==='move'){
      if(!points.current.has(e.pointerId))return;
      points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(g.mode==='pinch'){
        if(points.current.size===2){
          const [a,b]=[...points.current.values()],z=clampZoom(g.zoom*distance(a,b)/Math.max(1,g.distance)),r=el.getBoundingClientRect();
          pendingZoom.current={el,zoom:z,left:g.anchor*4*z-((a.x+b.x)/2-r.left)};
          if(!zoomRaf.current)zoomRaf.current=requestAnimationFrame(()=>{zoomRaf.current=0;const p=pendingZoom.current;pendingZoom.current=null;if(!p||!p.el.isConnected)return;if(p.zoom===latest.current.zoom){anchorAfterLayout.current=null;p.el.scrollLeft=p.left}else{anchorAfterLayout.current=p;latest.current.setZoom(p.zoom)}});
        }
        return;
      }
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(g.mode==='pending'&&Math.hypot(dx,dy)>8){
        clearTimer();
        g.mode=g.transitionUid?'transition':g.selected&&Math.abs(dx)>Math.abs(dy)?(g.handle?'trim':'move'):'pan';
      }
      if(g.mode==='pan'){el.scrollLeft=g.scrollX-dx;el.scrollTop=g.scrollY-dy}
      if(g.mode==='move'){
        const desired=g.start+Math.round(dx/px),start=Math.max(0,g.id&&o.snapMove?o.snapMove(g.id,desired):o.snap(desired));
        g.patch={start};if(g.node)g.node.style.left=`${start*px}px`;
      }
      if(g.mode==='trim'){
        const layer=o.project.layers.find(l=>l.id===g.id);if(!layer||layer.locked){g.patch=undefined;resetVisual();return}
        const next=trimLayer(layer,g.head?'start':'end',o.snap((g.head?g.start:g.start+g.duration)+Math.round(dx/px)),o.project.fps,Math.round(o.project.duration*o.project.fps));
        g.patch=g.head?{start:next.start,duration:next.duration}:{duration:next.duration};
        if(g.node){g.node.style.left=`${next.start*px}px`;g.node.style.width=`${Math.max(24,next.duration*px)}px`};
      }
      if(g.mode==='transition')g.transitionDuration=Math.max(1,Math.min(g.transitionMax||1,(g.transitionStart||1)+Math.round(dx/px)));
      return;
    }
    clearTimer();points.current.delete(e.pointerId);
    if(phase==='cancel'){cancelZoom();resetVisual();gesture.current=null;points.current.clear();return}
    if(points.current.size)return;
    resetVisual();
    if(g.transitionUid&&(g.mode==='pending'||g.mode==='transition')){
      if(g.id)o.select(g.id);
      o.transition(g.transitionUid,g.transitionDuration);
    }else if(g.mode==='pending'){
      if(g.id)o.select(g.id);
      else {const r=el.getBoundingClientRect();o.seek(o.snap(Math.round((e.clientX-r.left+el.scrollLeft)/px)))}
    }else if(g.id&&g.patch&&(g.patch.start!==undefined?g.patch.start!==g.start:g.patch.duration!==g.duration)){
      o.edit(g.id,g.patch);
    }
    gesture.current=null;
  };
  return {
    onClickCapture:(e:React.MouseEvent<HTMLDivElement>)=>{
      if(latest.current.enabled&&(e.nativeEvent as PointerEvent).pointerType==='touch'){
        e.preventDefault();e.stopPropagation(); // Touch selection was handled on release, including multi-select.
      }
    },
    onPointerDownCapture:(e:ReactPointerEvent<HTMLDivElement>)=>handle(e,'down'),
    onPointerMoveCapture:(e:ReactPointerEvent<HTMLDivElement>)=>handle(e,'move'),
    onPointerUpCapture:(e:ReactPointerEvent<HTMLDivElement>)=>handle(e,'up'),
    onPointerCancelCapture:(e:ReactPointerEvent<HTMLDivElement>)=>handle(e,'cancel'),
    onLostPointerCapture:(e:ReactPointerEvent<HTMLDivElement>)=>{if(points.current.has(e.pointerId))handle(e,'cancel')},
  };
}

/** View-only transform. Composition, quality and exported pixels are untouched. */
export function usePhonePreview(enabled:boolean) {
  const [view,setView]=useState({scale:1,x:0,y:0});
  const current=useRef(view),raf=useRef(0);
  const publish=(next:typeof view)=>{current.current=next;if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;setView(current.current)})};
  const points=useRef(new Map<number,Point>());
  const base=useRef({scale:1,x:0,y:0,distance:0,cx:0,cy:0});
  const reset=()=>{points.current.clear();cancelAnimationFrame(raf.current);raf.current=0;current.current={scale:1,x:0,y:0};setView(current.current)};
  useEffect(()=>{points.current.clear();cancelAnimationFrame(raf.current);raf.current=0;setView(current.current);return()=>{cancelAnimationFrame(raf.current);raf.current=0;points.current.clear()}},[enabled]);
  const handlers={
    onPointerDown:(e:ReactPointerEvent<HTMLDivElement>)=>{
      if(!enabled||e.pointerType!=='touch'||(e.target as HTMLElement).closest('button,.trace-panel,.camera-guide-overlay'))return;
      if(points.current.size>=2){points.current.clear();return}
      e.currentTarget.setPointerCapture(e.pointerId);
      points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const p=[...points.current.values()],a=p[0],b=p[1]||a;
      base.current={...current.current,distance:distance(a,b),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
    },
    onPointerMove:(e:ReactPointerEvent<HTMLDivElement>)=>{
      if(!points.current.has(e.pointerId))return;
      points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const p=[...points.current.values()],a=p[0],b=p[1]||a,g=base.current;
      const scale=p.length>1?Math.max(1,Math.min(4,g.scale*distance(a,b)/Math.max(1,g.distance))):g.scale;
      const r=e.currentTarget.getBoundingClientRect(),limitX=r.width*(scale-1)/2,limitY=r.height*(scale-1)/2;
      publish({scale,x:Math.max(-limitX,Math.min(limitX,g.x+(a.x+b.x)/2-g.cx)),y:Math.max(-limitY,Math.min(limitY,g.y+(a.y+b.y)/2-g.cy))});
    },
    onPointerUp:(e:ReactPointerEvent<HTMLDivElement>)=>{
      points.current.delete(e.pointerId);
      const a=[...points.current.values()][0];if(a)base.current={...current.current,distance:0,cx:a.x,cy:a.y};
    },
    onPointerCancel:()=>{points.current.clear()},
    onLostPointerCapture:(e:ReactPointerEvent<HTMLDivElement>)=>{if(points.current.has(e.pointerId))points.current.clear()},
  };
  return {view,reset,handlers:enabled?handlers:{}};
}

export function PhoneClipThumbnail({media,epoch}:{media:HTMLImageElement|HTMLVideoElement|undefined;epoch:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;if(!canvas||!media)return;
    try{canvas.getContext('2d')?.drawImage(media,0,0,80,44)}catch{/* Media is not decoded yet; the readiness epoch retries it. */}
  },[media,epoch]);
  return <canvas className="phone-clip-thumbnail" ref={ref} width={80} height={44} aria-hidden="true"/>;
}
