import React,{useMemo,useRef,useState} from 'react';
import {contourPath,moveVectorNode,setNodeMode,splitVectorSegment,removeVectorNode,setContourClosed,primitiveContour,MAX_VECTOR_NODES,type VectorContour,type Point} from './vectorNodes';
import {readVectorContours} from './vectorPathImport';
type Props={roundness?:number;contours?:VectorContour[];animated?:boolean;onAddKey?:(contours:VectorContour[])=>void;path?:string;shape:string;color:string;stroke:string;strokeWidth:number;locked:boolean;onCommit:(path:string,closed:boolean,contours:VectorContour[])=>void};
export function VectorNodeEditor(p:Props){
 const source=useMemo(()=>{try{if(p.contours?.length)return {contours:p.contours,error:''};if(p.path)return {contours:readVectorContours(p.path),error:''};const c=primitiveContour(p.shape,p.roundness);return {contours:c?[c]:[],error:c?'':'This primitive cannot be converted in the node editor yet.'}}catch(e){return {contours:[],error:e instanceof Error?e.message:String(e)}}},[p.path,p.shape,p.contours,p.roundness]);
 const [contour,setContour]=useState(0),[selected,setSelected]=useState(0),[draft,setDraft]=useState<VectorContour[]|null>(null);
 const drag=useRef<{index:number;contour:number;part:'point'|'in'|'out';pointer:number;base:VectorContour[];latest:VectorContour[];moved:boolean;view:{x:number;y:number;w:number;h:number};matrix:DOMMatrix|null}|null>(null);
 const svg=useRef<SVGSVGElement>(null);
 const contours=draft||source.contours,ci=Math.min(contour,Math.max(0,contours.length-1)),c=contours[ci],index=Math.min(selected,Math.max(0,(c?.nodes.length||1)-1));
 const bounds=useMemo(()=>{const points=source.contours.flatMap(c=>c.nodes.flatMap(n=>[n.point,{x:n.point.x+n.in.x,y:n.point.y+n.in.y},{x:n.point.x+n.out.x,y:n.point.y+n.out.y}]));
  if(!points.length)return{x:-256,y:-256,w:512,h:512};
  const minX=Math.min(-220,...points.map(v=>v.x)),maxX=Math.max(220,...points.map(v=>v.x)),minY=Math.min(-220,...points.map(v=>v.y)),maxY=Math.max(220,...points.map(v=>v.y)),size=Math.max(maxX-minX,maxY-minY)*1.17;
  return{x:(minX+maxX-size)/2,y:(minY+maxY-size)/2,w:size,h:size};
 },[source]);
 const box=drag.current?.view||bounds,unit=box.w/320;
 const commit=(all:VectorContour[])=>{if(p.locked)return;p.onCommit(all.map(contourPath).join(' '),all.every(c=>c.closed),all)};
 const replace=(next:VectorContour)=>commit(contours.map((v,i)=>i===ci?next:v));
 const start=(e:React.PointerEvent<SVGElement>,i:number,part:'point'|'in'|'out')=>{
  if(p.locked||e.button!==0||drag.current)return;e.preventDefault();e.stopPropagation();setSelected(i);
  e.currentTarget.setPointerCapture(e.pointerId);drag.current={index:i,contour:ci,part,pointer:e.pointerId,base:contours,latest:contours,moved:false,view:box,matrix:svg.current?.getScreenCTM()?.inverse()||null};
 };
 const move=(e:React.PointerEvent<SVGSVGElement>)=>{
  const d=drag.current;if(!d||d.pointer!==e.pointerId||!d.matrix)return;
  const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(d.matrix),limit=(n:number)=>Math.max(-100000,Math.min(100000,n));
  d.latest=d.base.map((c,i)=>i===d.contour?moveVectorNode(c,d.index,d.part,{x:limit(v.x),y:limit(v.y)}):c);d.moved=true;setDraft(d.latest);
 };
 const end=(e:React.PointerEvent<SVGSVGElement>,save:boolean)=>{const d=drag.current;if(!d||d.pointer!==e.pointerId)return;drag.current=null;setDraft(null);if(save&&d.moved)commit(d.latest)};
 if(!c)return <p className="inspect-hint" role="status">{source.error}</p>;
 const n=c.nodes[index],count=contours.reduce((v,c)=>v+c.nodes.length,0);
 const handle=(part:'in'|'out')=>{const h=n[part],x=n.point.x+h.x,y=n.point.y+h.y;if(Math.hypot(h.x,h.y)<.001)return null;return <g key={part}><line x1={n.point.x} y1={n.point.y} x2={x} y2={y} stroke="#a7b3c7" strokeWidth={unit}/><circle cx={x} cy={y} r={unit*5} fill="#15171b" stroke="#b9d2ff" strokeWidth={unit*2}/><circle aria-label={part==='in'?'Incoming handle':'Outgoing handle'} cx={x} cy={y} r={unit*15} fill="transparent" onPointerDown={e=>start(e,index,part)}/></g>};
 return <div className="vector-node-editor">
  {contours.length>1&&<label className="inline-setting">Contour<select value={ci} onChange={e=>{setContour(+e.target.value);setSelected(0)}}>{contours.map((_,i)=><option key={i} value={i}>Contour {i+1}</option>)}</select></label>}
  <svg ref={svg} aria-label="Vector node editor" viewBox={[box.x,box.y,box.w,box.h].join(' ')} onPointerMove={move} onPointerUp={e=>end(e,true)} onPointerCancel={e=>end(e,false)} onLostPointerCapture={e=>end(e,false)}>
   <path d={contours.map(contourPath).join(' ')} fill={contours.every(c=>c.closed)?p.color:'none'} fillOpacity=".75" stroke={p.strokeWidth?p.stroke:'#a7b3c7'} strokeWidth={Math.max(unit,p.strokeWidth)}/>
   <path d={contourPath(c)} fill="none" stroke="#a8c6ff" strokeWidth={unit*1.4}/>
   {handle('in')}{handle('out')}
   {c.nodes.map((n,i)=><g key={i}><rect x={n.point.x-unit*4} y={n.point.y-unit*4} width={unit*8} height={unit*8} rx={unit} fill={i===index?'#cce0ff':'#242a33'} stroke="#a8c6ff" strokeWidth={unit*1.5}/><circle cx={n.point.x} cy={n.point.y} r={unit*12} fill="transparent" aria-label={'Anchor '+(i+1)} onPointerDown={e=>start(e,i,'point')}/></g>)}
  </svg>
  <div className="vector-node-meta"><span>{count} anchors · {c.closed?'Closed':'Open'}</span><span>Anchor {index+1}</span></div>
  <label className="inline-setting">Anchor<select value={index} onChange={e=>setSelected(+e.target.value)}>{c.nodes.map((_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>
  <div className="prop-grid">{(['x','y'] as const).map(axis=><label key={axis}>Anchor {axis.toUpperCase()}<input type="number" disabled={p.locked} value={Math.round(n.point[axis]*100)/100} onChange={e=>{const value=Number(e.target.value);if(Number.isFinite(value))replace(moveVectorNode(c,index,'point',{...n.point,[axis]:Math.max(-100000,Math.min(100000,value))}))}}/></label>)}</div>
  <div className="action-grid">
   <button disabled={p.locked||p.animated||count>=MAX_VECTOR_NODES||!c.closed&&index===c.nodes.length-1} onClick={()=>{replace(splitVectorSegment(c,index));setSelected(index+1)}}>Insert anchor</button>
   <button disabled={p.locked||p.animated||c.nodes.length<=(c.closed?3:2)} onClick={()=>{replace(removeVectorNode(c,index));setSelected(Math.max(0,index-1))}}>Delete anchor</button>
   <button disabled={p.locked} aria-pressed={n.smooth} onClick={()=>replace(setNodeMode(c,index,true))}>Smooth</button>
   <button disabled={p.locked} onClick={()=>replace(setNodeMode(c,index,false))}>Corner</button>
   <button disabled={p.locked||p.animated||!c.closed&&c.nodes.length<3} onClick={()=>replace(setContourClosed(c,!c.closed))}>{c.closed?'Open path':'Close path'}</button>
  </div>
  {p.onAddKey&&<button className="wide-btn" disabled={p.locked} onClick={()=>p.onAddKey?.(contours)}>Add path keyframe</button>}{p.animated&&<p className="inspect-hint">Anchor count and contour closure stay fixed during animation. Edit anchor positions and handles to create new keys.</p>}<p className="inspect-hint">Drag anchors or Bézier handles. Select an anchor to insert after it. Each drag is one undoable edit.</p>
 </div>;
}
