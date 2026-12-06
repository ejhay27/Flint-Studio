import React,{useRef,useState} from 'react';
import {contourPath,type VectorContour,type Point} from './vectorNodes';
import {MAX_PEN_SAMPLES,stabilizeSample,fitPenStroke,pressureProfile,appendPrecisionAnchor,type PenSample} from './vectorPen';
import type {WidthProfile} from './strokeGeometry';
type Props={onCreate:(path:string,closed:boolean,profile:WidthProfile|undefined,color:string,width:number)=>void;onClose:()=>void};
export function VectorPenDialog({onCreate,onClose}:Props){
 const [mode,setMode]=useState<'freehand'|'pen'>('freehand'),[stabilize,setStabilize]=useState(.45),[tolerance,setTolerance]=useState(2),[pressure,setPressure]=useState(true),[color,setColor]=useState('#ffffff'),[width,setWidth]=useState(8);
 const [samples,setSamples]=useState<PenSample[]>([]),[contour,setContour]=useState<VectorContour>({closed:false,nodes:[]}),[error,setError]=useState('');
 const active=useRef<{id:number;start:PenSample;latest:PenSample;mode:'freehand'|'pen';samples:PenSample[];stylus:boolean}|null>(null),stylus=useRef(false),svg=useRef<SVGSVGElement>(null);
 const local=(e:PointerEvent):PenSample=>{const m=svg.current?.getScreenCTM()?.inverse();const p=m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m):{x:0,y:0};return {x:Math.max(-180,Math.min(180,p.x)),y:Math.max(-180,Math.min(180,p.y)),pressure:e.pointerType==='pen'?Math.max(0,Math.min(1,e.pressure)):.46}};
 const reset=()=>{active.current=null;setSamples([]);setContour({closed:false,nodes:[]});stylus.current=false;setError('')};
 const down=(e:React.PointerEvent<SVGSVGElement>)=>{if(active.current||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const p=local(e.nativeEvent);active.current={id:e.pointerId,start:p,latest:p,mode,samples:[p],stylus:e.pointerType==='pen'};if(mode==='freehand'){setContour({closed:false,nodes:[]});setSamples([p])}setError('')};
 const move=(e:React.PointerEvent<SVGSVGElement>)=>{const a=active.current;if(!a||a.id!==e.pointerId)return;const events=e.nativeEvent.getCoalescedEvents?.()||[];for(const v of events.length?events:[e.nativeEvent]){const p=local(v);if(a.mode==='pen'){a.latest=p;continue}if(a.samples.length>=MAX_PEN_SAMPLES)break;const q=stabilizeSample(a.latest,p,stabilize);if(Math.hypot(q.x-a.latest.x,q.y-a.latest.y)>.3){a.samples.push(q);a.latest=q}}if(a.mode==='freehand')setSamples(a.samples.slice())};
 const finish=(e:React.PointerEvent<SVGSVGElement>,save:boolean)=>{const a=active.current;if(!a||a.id!==e.pointerId)return;active.current=null;if(!save){if(a.mode==='freehand')setSamples([]);return}
  if(a.mode==='freehand'){const p=local(e.nativeEvent);if(a.samples.length<MAX_PEN_SAMPLES&&Math.hypot(p.x-a.latest.x,p.y-a.latest.y)>.3)a.samples.push({...p,pressure:a.latest.pressure});setSamples(a.samples.slice());stylus.current=a.stylus;const c=fitPenStroke(a.samples,tolerance);setContour(c||{closed:false,nodes:[]});if(!c)setError('Draw a longer stroke.')}
  else {const p=local(e.nativeEvent),handle={x:p.x-a.start.x,y:p.y-a.start.y};setContour(c=>appendPrecisionAnchor({...c,closed:false},a.start,Math.hypot(handle.x,handle.y)>3?handle:{x:0,y:0}))}
 };
 const preview=active.current?.mode==='freehand'&&samples.length?('M'+samples.map(p=>p.x+' '+p.y).join(' L')):contour.nodes.length?contourPath(contour):'';
 return <div className="vector-pen-overlay" role="dialog" aria-modal="true" aria-label="Vector drawing"><div className="vector-pen-panel">
  <header><strong>Vector drawing</strong><button onClick={onClose}>Close</button></header>
  <div className="action-grid"><button aria-pressed={mode==='freehand'} onClick={()=>{reset();setMode('freehand')}}>Freehand</button><button aria-pressed={mode==='pen'} onClick={()=>{reset();setMode('pen')}}>Precision pen</button></div>
  <svg ref={svg} viewBox="-180 -180 360 360" aria-label="Vector drawing canvas" onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}>
   {Array.from({length:13},(_,i)=><g key={i} stroke="#333945" strokeWidth=".5"><path d={'M'+(-180+i*30)+' -180V180'}/><path d={'M-180 '+(-180+i*30)+'H180'}/></g>)}
   <path d={preview} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill={contour.closed?color:'none'} fillOpacity=".25"/>
   {mode==='pen'&&contour.nodes.map((n,i)=><g key={i}><path d={'M'+(n.point.x+n.in.x)+' '+(n.point.y+n.in.y)+' L'+(n.point.x+n.out.x)+' '+(n.point.y+n.out.y)} stroke="#a4bdff"/><rect x={n.point.x-3} y={n.point.y-3} width="6" height="6" fill="#a4bdff"/></g>)}
  </svg>
  <div className="prop-grid"><label>Color<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label><label>Width<input type="number" min="1" max="50" value={width} onChange={e=>setWidth(Math.max(1,Math.min(50,+e.target.value||1)))}/></label></div>
  {mode==='freehand'?<><label className="inline-setting">Stabilizer<input type="range" min="0" max=".9" step=".05" value={stabilize} onChange={e=>setStabilize(+e.target.value)}/></label><label className="inline-setting">Simplify<input type="range" min=".5" max="10" step=".5" value={tolerance} onChange={e=>{const n=+e.target.value;setTolerance(n);const c=fitPenStroke(samples,n);if(c)setContour(c)}}/></label><label className="inline-setting">Stylus pressure<input type="checkbox" checked={pressure} onChange={e=>setPressure(e.target.checked)}/></label><p className="inspect-hint">Draw one stroke. The fitted Bézier path can be edited after creation. Pressure is applied to the saved stroke when a pen reports it.</p></>:<p className="inspect-hint">Tap to create an anchor; drag to define its Bézier handles.</p>}
  <div className="action-grid"><button onClick={reset}>Clear</button><button disabled={mode!=='pen'||!contour.nodes.length} onClick={()=>setContour(c=>({...c,closed:false,nodes:c.nodes.slice(0,-1)}))}>Undo anchor</button><button disabled={mode!=='pen'||contour.nodes.length<3} onClick={()=>setContour(c=>({...c,closed:!c.closed}))}>{contour.closed?'Open path':'Close path'}</button></div>
  {error&&<p role="status">{error}</p>}<button className="wide-btn" disabled={contour.nodes.length<2||!!active.current} onClick={()=>onCreate(contourPath(contour),contour.closed,mode==='freehand'&&pressure&&stylus.current?pressureProfile(samples):undefined,color,width)}>Create vector layer</button>
 </div></div>
}
