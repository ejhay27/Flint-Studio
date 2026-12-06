import React,{useEffect,useMemo,useRef,useState} from 'react';
import {eqResponse,eqPosition,measureChannel,meterPosition} from './audioMonitoring';
import type {AudioRack} from './audioProduction';
import './audioMonitoring.css';
type Stereo={left:AnalyserNode;right:AnalyserNode};
const dbLabel=(v:number)=>v<=-90?'−∞':v.toFixed(1);
export function StereoOutputMeter({source,playing}:{source:()=>Stereo|undefined;playing:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),read=useRef(source),running=useRef(playing),reset=useRef(0);read.current=source;running.current=playing;
 useEffect(()=>{
  let raf=0,last=0,seen=reset.current,held=[-90,-90],holdUntil=[0,0],clip=[false,false],samples=new Float32Array(2048);
  const draw=(now:number)=>{
   raf=requestAnimationFrame(draw);if(now-last<50)return;const elapsed=(now-last)/1000;last=now;
   const g=canvas.current?.getContext('2d');if(!g)return;
   if(seen!==reset.current){seen=reset.current;held=[-90,-90];holdUntil=[0,0];clip=[false,false]}
   const stereo=read.current(),nodes=[stereo?.left,stereo?.right];g.clearRect(0,0,300,94);g.font='10px sans-serif';
   for(let i=0;i<2;i++){
    const node=nodes[i];let level={peakDb:-90,rmsDb:-90,clipped:false};
    if(node&&running.current){if(samples.length!==node.fftSize)samples=new Float32Array(node.fftSize);node.getFloatTimeDomainData(samples);level=measureChannel(samples)}
    if(level.peakDb>=held[i]){held[i]=level.peakDb;holdUntil[i]=now+800}else if(now>holdUntil[i])held[i]=Math.max(level.peakDb,held[i]-elapsed*24);
    clip[i] ||= level.clipped;
    const y=12+i*30,x=25,w=212;g.fillStyle='#aeb8c3';g.fillText(i?'R':'L',8,y+11);g.fillStyle='#333b45';g.fillRect(x,y,w,13);
    g.fillStyle='#7ea88a';g.fillRect(x,y,w*meterPosition(level.rmsDb),13);
    const peakX=x+w*meterPosition(level.peakDb);g.fillStyle=level.clipped?'#f37777':'#e0c17f';g.fillRect(Math.min(x+w-2,peakX),y,2,13);
    g.fillStyle='#e2e7ee';g.fillRect(Math.min(x+w-1,x+w*meterPosition(held[i])),y,1,13);
    g.fillStyle=clip[i]?'#f37777':'#9ca7b4';g.fillText(clip[i]?'CLIP':dbLabel(level.peakDb),244,y+11);
   }
   for(const db of [-60,-48,-36,-24,-12,-6,0]){const x=25+212*meterPosition(db);g.fillStyle='#8e9ba9';g.fillRect(x,69,1,4);g.textAlign='center';g.fillText(String(db),x,85)}g.textAlign='left';
  };
  raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf);
 },[]);
 return <div className="audio-meter-box"><div className="audio-monitor-title"><strong>Master stereo</strong><button onClick={()=>{reset.current++}}>Reset peaks</button></div><canvas ref={canvas} width={300} height={94} aria-label="Left and right sample peak and RMS meters with clip hold"/><small>Sample dBFS · RMS bar · peak marker · sampled clip indicator</small></div>
}
export function EqualizerGraph({rack,sampleRate,locked,onChange}:{rack:AudioRack;sampleRate:number;locked:boolean;onChange:(patch:Partial<AudioRack>)=>void}){
 const [band,setBand]=useState<'low'|'lowMid'|'highMid'|'high'>('lowMid');
 const defs={low:{name:'Low shelf',hz:'lowHz',min:30,max:500,initial:120},lowMid:{name:'Low mid',hz:'lowMidHz',min:80,max:2500,initial:400},highMid:{name:'High mid',hz:'highMidHz',min:400,max:10000,initial:2500},high:{name:'High shelf',hz:'highHz',min:2000,max:18000,initial:8000}} as const;
 const d=defs[band],freq=rack[d.hz]??d.initial,qKey=band==='lowMid'?'lowMidQ':band==='highMid'?'highMidQ':null;
 const response=useMemo(()=>{try{return eqResponse(rack,sampleRate)}catch{return null}},[rack,sampleRate]);
 const x=(f:number)=>32+252*eqPosition(f),y=(db:number)=>76-Math.max(-24,Math.min(24,db))*2.6;
 return <div className="audio-eq-box"><div className="audio-monitor-title"><strong>Equalizer</strong><button disabled={locked} onClick={()=>onChange({highpass:20,low:0,lowMid:0,highMid:0,high:0,lowHz:120,lowMidHz:400,highMidHz:2500,highHz:8000,lowMidQ:.85,highMidQ:.85})}>Reset EQ</button></div>
 <svg viewBox="0 0 300 159" role="img" aria-label="Actual equalizer frequency response">
 {[-24,-12,0,12,24].map(db=><g key={db}><line x1={32} x2={284} y1={y(db)} y2={y(db)} className="eq-grid"/><text x={27} y={y(db)+3} textAnchor="end">{db}</text></g>)}
 {[20,100,1000,10000,20000].map(f=><g key={f}><line x1={x(f)} x2={x(f)} y1={y(24)} y2={y(-24)} className="eq-grid"/><text x={x(f)} y={153} textAnchor="middle">{f>=1000?f/1000+'k':f}</text></g>)}
 {response&&<path d={response.map((v,i)=>(i?'L':'M')+(32+252*i/(response.length-1))+' '+y(v)).join(' ')} className="eq-response"/>}
 {Object.entries(defs).map(([key,def])=><circle key={key} cx={x(rack[def.hz]??def.initial)} cy={y(rack[key as keyof typeof defs])} r={key===band?5:3} className={key===band?'eq-selected':'eq-point'}/>)}
 </svg>
 {!response&&<small>Frequency response unavailable on this device.</small>}
 {!rack.enabled&&<small>Processing bypassed.</small>}
 <div className="audio-eq-bands">{Object.entries(defs).map(([k,v])=><button key={k} aria-pressed={k===band} onClick={()=>setBand(k as typeof band)}>{v.name}</button>)}</div>
 <label className="audio-slider"><span>Frequency <b>{Math.round(freq)} Hz</b></span><input aria-label="EQ band frequency" disabled={locked} type="range" min={Math.log(d.min)} max={Math.log(d.max)} step={.005} value={Math.log(freq)} onChange={e=>onChange({[d.hz]:Math.round(Math.exp(+e.target.value))})}/></label>
 <label className="audio-slider"><span>Gain <b>{rack[band]} dB</b></span><input aria-label="EQ band gain" disabled={locked} type="range" min={-18} max={18} step={.5} value={rack[band]} onChange={e=>onChange({[band]:+e.target.value})}/></label>
 {qKey&&<label className="audio-slider"><span>Q <b>{(rack[qKey]??.85).toFixed(2)}</b></span><input aria-label="EQ band Q" disabled={locked} type="range" min={.2} max={8} step={.05} value={rack[qKey]??.85} onChange={e=>onChange({[qKey]:+e.target.value})}/></label>}
 <small>20 Hz–20 kHz · EQ only, excludes compressor and reverb</small>
 </div>
}
