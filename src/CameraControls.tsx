import {useState} from 'react';
import {Diamond} from 'lucide-react';
import {cameraAt,type CameraMove} from './cameraMotion';
import type {Layer} from './workspace';
import {normalizeDof,type DepthOfField} from './cinematic';

const moves:{id:CameraMove;name:string}[]=[
  {id:'orbit',name:'Orbit'},{id:'dolly',name:'Dolly'},{id:'truck',name:'Truck'},
  {id:'pedestal',name:'Pedestal'},{id:'pan',name:'Pan'},{id:'tilt',name:'Tilt'},{id:'roll',name:'Roll'},
];
type Props={
 layer:Layer;frame:number;width:number;height:number;fps:number;
 sample:ReturnType<typeof cameraAt>;
 onEdit:(key:'fov'|'zoom',value:number,keyframe?:boolean)=>void;
 onApply:(move:CameraMove,duration:number,amount:number)=>void;
 onLens?:(dof:DepthOfField)=>void;
};
/** Presets write the same keys shown in Transform and Graph editor. */
export function CameraControls({layer,frame,height,fps,sample,onEdit,onApply,onLens}:Props){
 const [move,setMove]=useState<CameraMove>('orbit'),[seconds,setSeconds]=useState(2),[amount,setAmount]=useState(30);
 const angular=['orbit','pan','tilt','roll'].includes(move);
 const remaining=Math.min(600,layer.start+layer.duration-1-Math.max(layer.start,frame));
 const usable=frame>=layer.start&&remaining>=1;
 const lens=normalizeDof(layer.dof)??{focusDistance:height/(2*Math.tan(Math.PI/8)),focusRange:height*.5,blurRadius:0};
 return <section className="inspect-section camera-controls" aria-label="Camera controls">
  <div className="inspect-head">CAMERA</div>
  {([['Field of view','fov',10,120,1],['Zoom','zoom',.1,4,.1]]as const).map(([label,key,min,max,step])=>
   <label className="inline-setting" key={key}>{label}
    <input aria-label={label} type="number" min={min} max={max} step={step} value={sample[key]} disabled={layer.locked}
     onChange={e=>onEdit(key,+e.target.value)}/>
    <button className="mini-diamond" aria-label={`Add ${label} keyframe`} title={`Add ${label} keyframe`}
     disabled={layer.locked} onClick={()=>onEdit(key,sample[key],true)}><Diamond size={12}/></button>
   </label>)}
  {onLens&&<><div className="inspect-head">DEPTH OF FIELD</div>
   {([['Focus distance','focusDistance',.1,50000,1],['Focus range','focusRange',1,50000,1],['Blur radius (1080p px)','blurRadius',0,32,1]] as const).map(([label,key,min,max,step])=>
   <label className="inline-setting" key={key}>{label}<input type="number" min={min} max={max} step={step} disabled={layer.locked} value={Math.round(lens[key]*100)/100} onChange={e=>onLens(normalizeDof({...lens,[key]:+e.target.value})!)}/></label>)}
   <p className="inspect-hint">Radius 0 disables lens blur. Uses perspective depth in the GPU compositor; focus is static for this camera.</p></>}
  <div className="inspect-head">CAMERA MOVE</div>
  <label className="inline-setting">Movement
   <select aria-label="Movement" value={move} onChange={e=>setMove(e.target.value as CameraMove)}>
    {moves.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
   </select>
  </label>
  <label className="inline-setting">Duration (s)<input type="number" min={1/fps} max={Math.max(1,remaining)/fps} step={1/fps}
   value={seconds} onChange={e=>setSeconds(+e.target.value)}/></label>
  <label className="inline-setting">{angular?'Angle (°)':'Distance (% height)'}<input type="number"
   min={angular?-360:-200} max={angular?360:200} step={1} value={amount} onChange={e=>setAmount(+e.target.value)}/></label>
  <button className="wide-btn" disabled={layer.locked||!usable||!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(amount)||amount===0}
   onClick={()=>onApply(move,Math.max(1,Math.min(remaining,Math.round(seconds*fps))),amount)}>Apply camera move</button>
  <p className="inspect-hint">{!usable?'Seek inside this camera clip to add a move.':'Replaces keys in this range. Undo restores them. Edit the generated keys in Transform or Graph editor.'}</p>
 </section>;
}
