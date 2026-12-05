import React,{useEffect,useRef,useState} from 'react';
import {analyzeScopes} from './colorScopes';
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
type Values=Record<string,number|string>;
export function RgbCurve({values,locked,onEdit}:{values:Values;locked:boolean;onEdit:(key:string,value:number)=>void}){
 const keys=['quarter','middle','threeQuarter'],channel=Math.max(0,Math.min(3,Math.round(Number(values.channel)||0))),color=['#d5d5d5','#ef7373','#71caa0','#779ceb'][channel];
 const [draft,setDraft]=useState<{key:string;value:number}|null>(null);const drag=useRef<{key:string;value:number}|null>(null);
 const points=[0,...keys.map((k,i)=>draft?.key===k?draft.value:clamp(Number(values[k]??(i+1)/4))),1];
 const position=(e:React.PointerEvent<SVGElement>)=>{const svg=e.currentTarget.closest('svg')!,r=svg.getBoundingClientRect();return clamp(1-((e.clientY-r.top)/r.height*160-12)/136)};
 return <div style={{display:'grid',gap:6}}>
 <label className="inline-setting">Channel<select disabled={locked} value={channel} onChange={e=>onEdit('channel',Number(e.target.value))}>{['RGB','Red','Green','Blue'].map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label>
 <svg aria-label="RGB tonal curve" viewBox="0 0 160 160" style={{width:'100%',maxHeight:180,background:'#191919',borderRadius:6,touchAction:'none'}}>
 {[0,1,2,3,4].map(i=><g key={i} opacity=".2" stroke="white" strokeWidth=".5"><path d={'M12 '+(12+34*i)+'H148'}/><path d={'M'+(12+34*i)+' 12V148'}/></g>)}
 <path d="M12 148L148 12" stroke="#777" strokeDasharray="3 3"/>
 <polyline points={points.map((v,i)=>(12+i*34)+','+(148-v*136)).join(' ')} fill="none" stroke={color} strokeWidth="2"/>
 {keys.map((key,i)=><circle key={key} cx={46+i*34} cy={148-points[i+1]*136} r="6" fill={color} style={{cursor:locked?'default':'ns-resize'}} onPointerDown={e=>{if(locked)return;e.currentTarget.setPointerCapture(e.pointerId);const value=position(e);drag.current={key,value};setDraft({key,value})}} onPointerMove={e=>{if(!drag.current||drag.current.key!==key)return;const value=position(e);drag.current={key,value};setDraft({key,value})}} onPointerUp={()=>{if(drag.current?.key===key){onEdit(key,Math.round(drag.current.value*1000)/1000);drag.current=null;setDraft(null)}}} onPointerCancel={()=>{drag.current=null;setDraft(null)}}/>)}
 </svg>
 </div>
}
export function BalanceWheel({values,locked,onEdit}:{values:Values;locked:boolean;onEdit:(patch:Record<string,number>)=>void}){
 const rgb=['red','green','blue'].map(k=>Number(values[k])||0),x=rgb[0]-(rgb[1]+rgb[2])/2,y=(rgb[1]-rgb[2])*Math.sqrt(3)/2;
 const [draft,setDraft]=useState<{x:number;y:number}|null>(null);const current=useRef<{x:number;y:number}|null>(null);
 const point=(e:React.PointerEvent<SVGSVGElement>)=>{const r=e.currentTarget.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width*.42),y=(r.top+r.height/2-e.clientY)/(r.height*.42);const len=Math.max(1,Math.hypot(x,y));return{x:x/len,y:y/len}};
 const release=()=>{if(!current.current)return;const {x,y}=current.current;onEdit({red:Math.round(x*100)/100,green:Math.round((-.5*x+.866*y)*100)/100,blue:Math.round((-.5*x-.866*y)*100)/100});current.current=null;setDraft(null)};
 const p=draft??{x:x/Math.max(1,Math.hypot(x,y)),y:y/Math.max(1,Math.hypot(x,y))};
 return <div style={{display:'grid',gap:6}}>
 <label className="inline-setting">Range<select disabled={locked} value={Math.round(Number(values.range)||0)} onChange={e=>onEdit({range:Number(e.target.value)})}>{['Shadows','Midtones','Highlights'].map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label>
 <svg aria-label="Tonal color balance wheel" viewBox="0 0 160 160" style={{width:'100%',maxHeight:160,touchAction:'none'}} onPointerDown={e=>{if(locked)return;e.currentTarget.setPointerCapture(e.pointerId);current.current=point(e);setDraft(current.current)}} onPointerMove={e=>{if(current.current){current.current=point(e);setDraft(current.current)}}} onPointerUp={release} onPointerCancel={()=>{current.current=null;setDraft(null)}}>
 <circle cx="80" cy="80" r="67" fill="#242424"/>
 {Array.from({length:72},(_,i)=>{const a=i*Math.PI/36,b=(i+1)*Math.PI/36;return <path key={i} d={'M80 80L'+(80+67*Math.cos(a))+' '+(80-67*Math.sin(a))+' A67 67 0 0 0 '+(80+67*Math.cos(b))+' '+(80-67*Math.sin(b))+'Z'} fill={'hsl('+i*5+' 65% 45%)'}/>})}
 <circle cx="80" cy="80" r="39" fill="#777" opacity=".45"/>
 <circle cx={80+p.x*67} cy={80-p.y*67} r="6" fill="#fff" stroke="#151515" strokeWidth="2"/>
 </svg><button disabled={locked} className="wide-btn" onClick={()=>onEdit({red:0,green:0,blue:0})}>Center balance</button>
 </div>
}
export function ColorScopes({source,paused}:{source:()=>HTMLCanvasElement|null;paused:boolean}){
 const [open,setOpen]=useState(false),[mode,setMode]=useState('histogram'),[ready,setReady]=useState(false);const view=useRef<HTMLCanvasElement>(null),latest=useRef(source);latest.current=source;
 useEffect(()=>{if(!open||paused)return;const sample=document.createElement('canvas');sample.width=128;sample.height=72;const ctx=sample.getContext('2d',{willReadFrequently:true});
 const tick=()=>{const canvas=latest.current(),target=view.current,g=target?.getContext('2d');if(!canvas||!canvas.width||!ctx||!g)return;
 try{ctx.clearRect(0,0,128,72);ctx.drawImage(canvas,0,0,128,72);const data=analyzeScopes(ctx.getImageData(0,0,128,72).data,128,72);
 g.fillStyle='#171717';g.fillRect(0,0,256,128);
 if(mode==='histogram'){const max=Math.max(1,...data.histogram.flatMap(x=>Array.from(x)));data.histogram.forEach((h,i)=>{g.strokeStyle=['#ec6969','#69d19d','#779eea'][i];g.beginPath();h.forEach((n,x)=>{const y=124-n/max*118;if(x===0)g.moveTo(x*4,y);else g.lineTo(x*4,y)});g.stroke()})}
 else{const field=mode==='waveform'?data.wave:data.vector;const max=Math.max(1,...field);for(let y=0;y<64;y++)for(let x=0;x<64;x++){const n=field[y*64+x];if(n){g.fillStyle='rgba(126,224,184,'+Math.min(1,Math.sqrt(n/max)*.9+.1)+')';g.fillRect(x*4,y*2,4,2)}}}
 setReady(data.count>0);
 }catch{setReady(false)}};
 tick();const timer=window.setInterval(tick,250);return()=>{clearInterval(timer);sample.width=sample.height=0};
 },[open,paused,mode]);
 return <section className="inspect-section"><div className="inspect-head">COLOR SCOPES <button onClick={()=>setOpen(v=>!v)}>{open?'Close':'Open'}</button></div>{open&&<><select aria-label="Color scope" value={mode} onChange={e=>setMode(e.target.value)}><option value="histogram">RGB histogram</option><option value="waveform">Luma waveform</option><option value="vector">Vectorscope</option></select><canvas ref={view} width="256" height="128" style={{width:'100%',background:'#171717'}}/><p className="inspect-hint">{paused?'Paused during export':ready?'Sampled display preview':'Waiting for preview'}</p></>}</section>
}
