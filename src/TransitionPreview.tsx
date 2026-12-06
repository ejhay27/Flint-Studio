import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {FlintCompositor} from './compositor';
import {compileEffectStack,hexColor} from './effects';
import {applyTransitionMotion} from './transitionMotion';
import {transitionProgressAt,transitionRoleCode} from './transitionTiming';
import {ease} from './groupMotion';
import type {TransitionDef,TransitionInstance} from './transitions';
const W=320,H=180,FPS=24;
function sample(incoming:boolean){
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d');if(!g)throw Error('Sample canvas unavailable');
 const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,incoming?'#153e53':'#733e64');sky.addColorStop(1,incoming?'#86bdb1':'#efbd86');g.fillStyle=sky;g.fillRect(0,0,W,H);
 g.fillStyle=incoming?'#e6f3c9':'#ffe3a2';g.beginPath();g.arc(incoming?82:235,45,25,0,Math.PI*2);g.fill();
 for(let k=0;k<3;k++){g.fillStyle=(incoming?['#407d86','#316068','#193b48']:['#a76977','#714c6f','#392e4c'])[k];g.beginPath();g.moveTo(0,H);for(let i=0;i<=8;i++)g.lineTo(i*W/8,86+k*25+Math.sin(i*2+k+(incoming?2:0))*19);g.lineTo(W,H);g.closePath();g.fill()}
 g.fillStyle='#fff';g.font='bold 18px sans-serif';g.fillText(incoming?'B':'A',18,27);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
type Props={definition:TransitionDef;duration:number;fps:number;direction:number;intensity:number;color:string;easing?:string};
export function TransitionPreview({definition,duration,fps,direction,intensity,color,easing='Ease in out'}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),settings=useRef({definition,duration,fps,direction,intensity,color,easing}),frame=useRef(0),playingRef=useRef(true),compareRef=useRef(false);
 const [playing,setPlaying]=useState(true),[compare,setCompare]=useState(false),[position,setPosition]=useState(0),[error,setError]=useState('');
 settings.current={definition,duration,fps,direction,intensity,color,easing};playingRef.current=playing;compareRef.current=compare;
 useEffect(()=>{
  const target=canvas.current;if(!target)return;let raf=0,last=0,lastKey='',disposed=false;
  let renderer:THREE.WebGLRenderer|undefined,geo:THREE.PlaneGeometry|undefined,compositor:FlintCompositor|undefined;
  const textures:THREE.Texture[]=[],materials:THREE.ShaderMaterial[]=[],meshes:THREE.Mesh[]=[];
  const cleanup=()=>{if(disposed)return;disposed=true;cancelAnimationFrame(raf);compositor?.dispose();geo?.dispose();materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer?.dispose();renderer?.forceContextLoss()};
  setError('');
  try{
   renderer=new THREE.WebGLRenderer({canvas:target,alpha:false,antialias:false});renderer.setPixelRatio(1);renderer.setSize(W,H,false);renderer.setClearColor(0x181818,1);
   const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,W/H,.1,3000);camera.position.z=H/(2*Math.tan(35*Math.PI/360));camera.updateProjectionMatrix();
   geo=new THREE.PlaneGeometry(W,H);
   const shader=compileEffectStack();
   for(let i=0;i<2;i++){
    const texture=sample(i===1);textures.push(texture);
    const mat=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.FrontSide,uniforms:{map:{value:texture},flintLut:{value:null},flintLutSize:{value:0},flintLutMin:{value:new THREE.Vector3()},flintLutMax:{value:new THREE.Vector3(1,1,1)},flintEffectCount:{value:0},flintEffectTypes:{value:Array(16).fill(0)},flintEffectParams:{value:Array.from({length:16},()=>new THREE.Vector4())},flintEffectColors:{value:Array.from({length:16},()=>new THREE.Vector3())},flintFrame:{value:0},flintTransition:{value:new THREE.Vector4()},flintTransitionColor:{value:new THREE.Vector3()}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D map;varying vec2 vUv;'+shader+'\nvoid main(){gl_FragColor=flintApply(texture2D(map,vUv),vUv);\n#include <colorspace_fragment>\n}'});
    materials.push(mat);const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=i;scene.add(mesh);meshes.push(mesh);
   }
   let shaderError=false;renderer.debug.onShaderError=()=>{shaderError=true};
   const draw=(now:number)=>{
    if(disposed)return;
    try{
     const interval=1000/FPS;if(!last)last=now-interval;
     if(now-last>=interval){
      const elapsed=Math.min(.1,(now-last)/1000);last=now;
      const s=settings.current,seconds=Math.max(.2,Math.min(10,s.duration/Math.max(1,s.fps)));
      if(playingRef.current){frame.current=(frame.current+elapsed/(seconds+1))%1;setPosition(frame.current)}
      const key=JSON.stringify([s,frame.current,compareRef.current]);
      if(key!==lastKey){lastKey=key;
       const raw=Math.max(0,Math.min(1,(frame.current*(seconds+1)-.5)/seconds));
       const transition:TransitionInstance={uid:'demo',from:'a',to:'b',type:s.definition.id,start:0,duration:Math.max(2,s.duration),intensity:s.intensity,direction:s.direction,easing:s.easing,enabled:true,color:s.color};
       const progress=transitionProgressAt(transition,raw*(transition.duration-1),ease);
       const dip=s.definition.id==='fade-white'?'#ffffff':s.definition.id==='dip-color'?s.color:'#000000';
       for(let i=0;i<2;i++){const mesh=meshes[i],mat=materials[i],incoming=i===1;mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.set(1,1,1);mesh.visible=!compareRef.current||(incoming?raw>=.5:raw<.5);
        mat.uniforms.flintFrame.value=raw*seconds;
        mat.uniforms.flintTransition.value.set(compareRef.current?0:s.definition.shader,progress,transitionRoleCode(incoming,s.direction),s.intensity);mat.uniforms.flintTransitionColor.value.set(...hexColor(dip));
        if(!compareRef.current)applyTransitionMotion(mesh,transition,progress,incoming,W,H,s.intensity);
       }
       if(s.definition.id==='crossfade'&&!compareRef.current){compositor??=new FlintCompositor(renderer!);compositor.render({scene,camera,width:W,height:H,background:'#181818',items:meshes.map((mesh,i)=>({type:'layer',id:'demo-'+i,objects:[mesh],crossfadePair:'demo'}))});if(compositor.stats.shaderErrors.length)throw Error(compositor.stats.shaderErrors[0]);}else renderer!.render(scene,camera);if(shaderError)throw Error('Transition shader compilation failed');
      }
     }
     raf=requestAnimationFrame(draw);
    }catch(e){setError(e instanceof Error?e.message:'Preview unavailable');cleanup()}
   };
   raf=requestAnimationFrame(draw);
  }catch(e){setError(e instanceof Error?e.message:'GPU preview unavailable');cleanup()}
  return cleanup;
 },[]);
 return <div className="transition-preview">
 <div className="demo-screen"><canvas ref={canvas} width={W} height={H} aria-label={definition.name+' transition demonstration'}/></div>
 {error&&<small role="status">{error}</small>}
 <label className="transition-scrub">Preview position<input aria-label="Scrub transition preview" type="range" min={0} max={1} step={.001} value={position} onChange={e=>{const v=+e.target.value;frame.current=v;setPosition(v);setPlaying(false)}}/></label>
 <div className="action-grid"><button onClick={()=>setPlaying(v=>!v)}>{playing?'Pause':'Play'}</button><button onClick={()=>{frame.current=0;setPosition(0);setPlaying(true)}}>Replay</button><button aria-pressed={compare} onClick={()=>setCompare(v=>!v)}>{compare?'Show transition':'Compare hard cut'}</button></div>
 <small className="demo-note">Generated A/B clips · shared transition shader and motion · 320 × 180</small>
 </div>;
}
