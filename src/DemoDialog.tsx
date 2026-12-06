import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {isSpatialShader} from './spatialEffects';
import {FlintCompositor,type EffectUniforms,type RenderItem} from './compositor';
import {createEffect,effectVector,hexColor,type EffectDefinition} from './effects';
import {newTextAnimation,type TextAnimationDef} from './typography';
import {evaluateText,renderText} from './textRenderer';
import {applyPresets,PRESET_LABELS,type AnimationPreset,type PresetSlot} from './animationPresets';
import {DEMO_LABELS,DEMO_STRENGTHS,effectPresetNames,withEffectPreset,textPreset,motionPreset,textAnimationDescription,PRESET_DESCRIPTIONS,type DemoStrength} from './demoPresets';
export type DemoItem={kind:'effect';def:EffectDefinition}|{kind:'text';def:TextAnimationDef}|{kind:'motion';slot:PresetSlot;preset:AnimationPreset};
const W=320,H=180,FPS=24;
function sampleScene(ctx:CanvasRenderingContext2D,t:number){
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#243c70');sky.addColorStop(.52,'#e69e83');sky.addColorStop(1,'#443653');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#ffd6a1';ctx.beginPath();ctx.arc(230+Math.sin(t)*12,50,24,0,Math.PI*2);ctx.fill();
 for(let k=0;k<3;k++){ctx.fillStyle=['#536b83','#34485f','#243547'][k];ctx.beginPath();ctx.moveTo(0,H);for(let i=0;i<=8;i++)ctx.lineTo(i*W/8,90+k*19+Math.sin(i*2+k+t*.3)*22);ctx.lineTo(W,H);ctx.closePath();ctx.fill()}
 ctx.fillStyle='#f1b267';ctx.fillRect(56+Math.sin(t*2)*18,98,44,43);ctx.fillStyle='#78d4c4';ctx.beginPath();ctx.arc(160,118,21,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 18px sans-serif';ctx.fillText('Flint',15,26);
}
export function DemoDialog({item,onClose,onApply,locked}:{item:DemoItem;onClose:()=>void;onApply:(s:DemoStrength)=>void;locked:boolean}){
 const [strength,setStrength]=useState<DemoStrength>('default'),[playing,setPlaying]=useState(true),[error,setError]=useState(''),[compare,setCompare]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),video=useRef<HTMLVideoElement>(null),clock=useRef(0),playingRef=useRef(true),compareRef=useRef(false),[streaming,setStreaming]=useState(false);
 useEffect(()=>{playingRef.current=playing},[playing]);useEffect(()=>{compareRef.current=compare},[compare]);
 useEffect(()=>{
  const c=canvas.current,g=c?.getContext('2d');if(!c||!g)return;
  let raf=0,prev=0,lastDraw=-1,lastCompare=false,stopped=false,cleanup=()=>{},stream:MediaStream|undefined;
  setError('');setStreaming(false);clock.current=0;
  let period=3;let render=(t:number)=>{sampleScene(g,t)};
  if(item.kind==='effect'){
   let renderer:THREE.WebGLRenderer|undefined,comp:FlintCompositor|undefined,texture:THREE.CanvasTexture|undefined,geo:THREE.PlaneGeometry|undefined,mat:THREE.MeshBasicMaterial|undefined,backTex:THREE.CanvasTexture|undefined,backMat:THREE.MeshBasicMaterial|undefined;
   cleanup=()=>{comp?.dispose();geo?.dispose();mat?.dispose();texture?.dispose();backMat?.dispose();backTex?.dispose();renderer?.dispose();renderer?.forceContextLoss()};
   try{
    const source=document.createElement('canvas');source.width=W;source.height=H;const sg=source.getContext('2d');if(!sg)throw Error('Sample canvas unavailable');
    const surface=document.createElement('canvas');surface.width=W;surface.height=H;
    renderer=new THREE.WebGLRenderer({canvas:surface,alpha:true,antialias:false,preserveDrawingBuffer:true});renderer.setSize(W,H,false);
    comp=new FlintCompositor(renderer);texture=new THREE.CanvasTexture(source);texture.colorSpace=THREE.SRGBColorSpace;
    geo=new THREE.PlaneGeometry(2,2);mat=new THREE.MeshBasicMaterial({map:texture,transparent:true});const mesh=new THREE.Mesh(geo,mat),scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;scene.add(mesh);
    const fx=withEffectPreset(createEffect(item.def.id),item.def,strength),colors=Array.from({length:16},()=>new THREE.Vector3()),params=Array.from({length:16},()=>new THREE.Vector4()),types=Array(16).fill(0);types[0]=item.def.shader;const color=item.def.params.find(p=>p.type==='color');if(color)colors[0].set(...hexColor(fx.params[color.key]));
    const pack:EffectUniforms={count:1,types,params,colors,key:'demo:'+fx.type,frame:0};
    const spatial=isSpatialShader(item.def.shader),demoObjects:THREE.Object3D[]=[mesh];
    if(spatial){camera.far=5000;camera.position.z=3000;camera.updateProjectionMatrix();mesh.scale.set(.27,.68,1);mesh.position.set(-.66,0,2300);for(const [x,z] of [[0,1500],[.66,300]]){const panel=new THREE.Mesh(geo,mat);panel.scale.copy(mesh.scale);panel.position.set(x,0,z);scene.add(panel);demoObjects.push(panel)}}
    const alphaSample=(item.def.shader>=86&&item.def.shader<=89)||(item.def.shader>=98&&item.def.shader<=107&&![101,102].includes(item.def.shader))||item.def.shader===142;const backdrop=item.def.shader===105?document.createElement('canvas'):null;let backMesh:THREE.Mesh|undefined,backCtx:CanvasRenderingContext2D|null=null;if(backdrop){backdrop.width=W;backdrop.height=H;backCtx=backdrop.getContext('2d');backTex=new THREE.CanvasTexture(backdrop);backTex.colorSpace=THREE.SRGBColorSpace;backMat=new THREE.MeshBasicMaterial({map:backTex});backMesh=new THREE.Mesh(geo,backMat);backMesh.position.z=-.1;scene.add(backMesh)}
    render=t=>{if(alphaSample){sg.clearRect(0,0,W,H);const x=W*.5+Math.sin(t*2)*22,y=H*.5;const grad=sg.createRadialGradient(x,y,20,x,y,48);grad.addColorStop(0,'#8cccf0');grad.addColorStop(.75,'#8cccf0');grad.addColorStop(1,'#8cccf000');sg.fillStyle=grad;sg.beginPath();sg.arc(x,y,48,0,Math.PI*2);sg.fill();sg.fillStyle='#f7c27d';sg.fillRect(54,100,42,42);sg.fillStyle='#fff';sg.font='bold 19px sans-serif';sg.fillText('Flint',x-22,y+7)}else{sampleScene(sg,t);if(fx.type==='color-despill'){sg.fillStyle='#71eab2';sg.fillRect(110,40,65,90)}}if(backCtx&&backTex){sampleScene(backCtx,t);backTex.needsUpdate=true}if(fx.type==='chroma-key'){sg.fillStyle='#00ff00';sg.fillRect(0,0,50,H)}texture!.needsUpdate=true;params[0].set(...effectVector(fx,Math.round(t*FPS)));pack.frame=t;const items:RenderItem[]=[...(backMesh?[{type:'layer' as const,id:'background',objects:[backMesh]}]:[]),{type:'layer',id:'demo',objects:demoObjects,effects:compareRef.current?null:pack}];comp!.render({scene,camera,items,width:W,height:H,background:'#161b23',temporal:{frame:Math.round(t*FPS),step:1,revision:fx,session:'demo'}});if(comp!.stats.shaderErrors.length)throw Error('Effect shader preview unavailable');g.clearRect(0,0,W,H);g.drawImage(surface,0,0,W,H)};
   }catch(e){cleanup();cleanup=()=>{};setError('This effect preview requires a working GPU renderer.');render=t=>sampleScene(g,t)}
  }else if(item.kind==='text'){
   const anim=textPreset(newTextAnimation(item.def.id,0),strength);period=Math.max(3,anim.duration/FPS+.7);const layer={text:'Flint Studio',color:'#f5eae0',fontSize:34,fontWeight:700,fontFamily:'sans-serif',textAlign:'center' as const,textAnimations:[anim]};
   render=t=>{g.fillStyle='#202633';g.fillRect(0,0,W,H);const f=Math.round(t*FPS),a=evaluateText(layer,0,0,1,0,1,f,FPS);g.save();g.translate(W/2+a.x,H/2+a.y);g.globalAlpha=Math.max(0,Math.min(1,a.opacity));g.rotate(a.rotation*Math.PI/180);g.scale(a.scale*Math.cos(a.rotationY*Math.PI/180),a.scale*Math.cos(a.rotationX*Math.PI/180));renderText(g,layer,W,H,W,H,f,FPS);g.restore()};
  }else{
   const preset=motionPreset(item.preset,strength);period=Math.min(121,Math.max(3,preset.duration+.5));
   render=t=>{g.fillStyle='#202633';g.fillRect(0,0,W,H);const pose=applyPresets({x:W/2,y:H/2,scale:1,rotation:0,opacity:1},{[item.slot]:preset},Math.round(t*FPS),0,Math.max(2,Math.round(period*FPS)),FPS);g.save();g.translate(pose.x,pose.y);g.rotate(pose.rotation*Math.PI/180);g.scale(pose.scale,pose.scale);g.globalAlpha=pose.opacity;g.fillStyle='#a4bdff';g.beginPath();g.roundRect(-36,-36,72,72,12);g.fill();g.restore()};
  }
  const draw=(now:number)=>{if(stopped)return;if(!prev)prev=now;const interval=1000/FPS,elapsed=now-prev;if(elapsed>=interval){prev=now-elapsed%interval;if(playingRef.current){const count=Math.max(1,Math.round(period*FPS)),next=(Math.round(clock.current*FPS)+1)%count;clock.current=next/FPS}const frame=Math.round(clock.current*FPS);if(frame!==lastDraw||compareRef.current!==lastCompare){lastDraw=frame;lastCompare=compareRef.current;try{render(clock.current)}catch{setError('Preview renderer could not display this item.');return}}}raf=requestAnimationFrame(draw)};
  try{render(0);lastDraw=0;lastCompare=compareRef.current}catch{setError('Preview renderer could not display this item.')}
  try{if(c.captureStream&&video.current){stream=c.captureStream(FPS);video.current.srcObject=stream;video.current.play().then(()=>{if(!stopped)setStreaming(true)}).catch(()=>{})}}catch{}
  raf=requestAnimationFrame(draw);
  return()=>{stopped=true;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());if(video.current)video.current.srcObject=null;cleanup()};
 },[item,strength]);
 const title=item.kind==='motion'?PRESET_LABELS[item.preset.name]:item.def.name;
 const description=item.kind==='motion'?PRESET_DESCRIPTIONS[item.preset.name]:item.kind==='text'?textAnimationDescription(item.def.id,item.def.description):item.def.description;
 const variants=item.kind==='effect'?effectPresetNames(item.def):DEMO_STRENGTHS;
 return <div className="demo-overlay" role="dialog" aria-modal="true" aria-label={title+' demonstration'}><div className="demo-panel">
 <header><strong>{title}</strong><button onClick={onClose}>Close</button></header>
 <p>{description}</p>
 <div className="demo-screen"><canvas ref={canvas} width={W} height={H} style={{display:streaming?'none':'block'}}/><video ref={video} muted playsInline autoPlay aria-label={title+' video preview'} style={{display:streaming?'block':'none'}}/></div>
 {error&&<p role="status">{error}</p>}
 <div className="action-grid"><button onClick={()=>setPlaying(p=>!p)}>{playing?'Pause':'Play'}</button><button onClick={()=>{clock.current=0;setPlaying(true)}}>Replay</button>{item.kind==='effect'&&<button aria-pressed={compare} onClick={()=>setCompare(v=>!v)}>{compare?'Show effect':'Show original'}</button>}</div>
 <label className="inline-setting">Preset<select value={strength} onChange={e=>setStrength(e.target.value as DemoStrength)}>{variants.map(v=><option key={v} value={v}>{DEMO_LABELS[v]}</option>)}</select></label>
 <button className="wide-btn" disabled={locked} onClick={()=>onApply(strength)}>Apply {DEMO_LABELS[strength]} preset</button>
 <small className="demo-note">Generated sample · {streaming?'live video':'live canvas'} · 320 × 180</small>
 </div></div>
}
