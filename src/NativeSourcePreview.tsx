import React,{useEffect,useRef,useState} from 'react';
import {decodeNativeSource} from './nativeSource';
export function NativeSourcePreview({source,timeUs,disabled}:{source:()=>Promise<Blob|undefined>;timeUs:number;disabled:boolean}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[ready,setReady]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),cancel=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancel.current=true;if(canvas.current)canvas.current.width=canvas.current.height=0}},[]);
 const inspect=async()=>{
  if(busy||disabled)return;cancel.current=false;setBusy(true);setReady(false);setStatus('Reading local source…');
  try{
   const blob=await source();if(!blob)throw Error('Relink the original media first');
   const r=await decodeNativeSource(blob,timeUs,640,()=>cancel.current);
   if(!mounted.current||cancel.current)return;
   const target=canvas.current;if(!target)throw Error('Preview canvas unavailable');
   const tmp=document.createElement('canvas');tmp.width=r.width;tmp.height=r.height;
   const g=tmp.getContext('2d');if(!g)throw Error('Preview unavailable');
   g.putImageData(new ImageData(r.data,r.width,r.height),0,0);
   const angle=((r.rotation%360)+360)%360,swap=angle===90||angle===270;
   target.width=swap?r.height:r.width;target.height=swap?r.width:r.height;
   const ctx=target.getContext('2d');if(!ctx)throw Error('Preview unavailable');
   ctx.translate(target.width/2,target.height/2);ctx.rotate([90,180,270].includes(angle)?angle*Math.PI/180:0);ctx.drawImage(tmp,-r.width/2,-r.height/2);tmp.width=tmp.height=0;
   setReady(true);setStatus((r.timestampUs/1000000).toFixed(3)+' s · '+r.codec);
  }catch(e){if(mounted.current)setStatus(cancel.current?'Source preview cancelled':e instanceof Error?e.message:String(e))}
  finally{if(mounted.current)setBusy(false)}
 };
 return <div style={{display:'grid',gap:6}}>
  <button className="wide-btn" disabled={busy||disabled} onClick={()=>void inspect()}>Decode native source frame</button>
  {busy&&<button onClick={()=>{cancel.current=true;setStatus('Cancelling…')}}>Cancel preview</button>}
  <canvas ref={canvas} width="1" height="1" style={{display:ready?'block':'none',width:'100%',maxHeight:220,objectFit:'contain',background:'#151515'}}/>
  {status&&<p className="inspect-hint" role="status">{status}</p>}
  <p className="inspect-hint">Experimental local source preview; shows the first decoded frame at or after the requested source time.</p>
 </div>
}
