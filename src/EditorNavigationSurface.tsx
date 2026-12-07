import {useRef,type PointerEvent,type WheelEvent} from 'react';
import {navigateEditor,zoomEditor,type EditorPose,type EditorView,type NavigationTool} from './editorCamera';
export function EditorNavigationSurface({view,tool,onChange}:{view:EditorView;tool:NavigationTool;onChange:(f:(p:EditorPose)=>EditorPose)=>void}){
 const pointers=useRef(new Map<number,{x:number;y:number}>());
 const down=(e:PointerEvent<HTMLDivElement>)=>{
  if(e.pointerType==='mouse'&&e.button!==0&&e.button!==1&&e.button!==2)return;
  e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
 };
 const move=(e:PointerEvent<HTMLDivElement>)=>{
  const old=pointers.current.get(e.pointerId);if(!old)return;
  e.preventDefault();e.stopPropagation();
  const other=[...pointers.current].find(([id])=>id!==e.pointerId)?.[1],dx=e.clientX-old.x,dy=e.clientY-old.y;
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const height=e.currentTarget.clientHeight;
  if(other){const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
   onChange(p=>navigateEditor(zoomEditor(p,before>4&&after>4?before/after:1),view,'pan',dx/2,dy/2,height));
  }else onChange(p=>navigateEditor(p,view,e.shiftKey||(e.buttons&4)?'pan':(e.buttons&2)?'fly':tool,dx,dy,height));
 };
 const end=(e:PointerEvent<HTMLDivElement>)=>{pointers.current.delete(e.pointerId);e.stopPropagation()};
 const wheel=(e:WheelEvent<HTMLDivElement>)=>{e.stopPropagation();onChange(p=>zoomEditor(p,Math.exp(Math.max(-250,Math.min(250,e.deltaY))*.002)))};
 return <div aria-label="3D editor navigation surface" role="region" tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onWheel={wheel} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{const d:Record<string,[number,number]>={ArrowLeft:[-25,0],ArrowRight:[25,0],ArrowUp:[0,-25],ArrowDown:[0,25]};if(d[e.key]){e.preventDefault();const [x,y]=d[e.key],h=e.currentTarget.clientHeight;onChange(p=>navigateEditor(p,view,tool,x,y,h))}else if(e.key==='+'||e.key==='='){e.preventDefault();onChange(p=>zoomEditor(p,.85))}else if(e.key==='-'){e.preventDefault();onChange(p=>zoomEditor(p,1.18))}}} style={{position:'absolute',inset:0,zIndex:6,touchAction:'none',cursor:tool==='pan'?'move':'grab'}}/>;
}
