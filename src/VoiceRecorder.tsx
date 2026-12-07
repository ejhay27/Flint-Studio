import React,{useEffect,useRef,useState} from 'react';
import {Mic,Square} from 'lucide-react';
import {decodeAudio,encodeWav} from './audio';

const MAX_SECONDS=90, MAX_BYTES=24*1024*1024;
type Session={stream:MediaStream;recorder:MediaRecorder;chunks:Blob[];bytes:number;started:number;timer:number;discard:boolean};
const release=(s:MediaStream)=>s.getTracks().forEach(track=>track.stop());

/** Foreground, user-initiated voiceovers. Nothing is uploaded or recorded in the background. */
export function VoiceRecorder({disabled,onImport}:{disabled?:boolean;onImport:(file:File)=>Promise<void>}){
 const session=useRef<Session|null>(null),alive=useRef(true),opening=useRef(false),importRef=useRef(onImport);
 const [state,setState]=useState<'idle'|'requesting'|'recording'|'saving'>('idle'),[seconds,setSeconds]=useState(0),[error,setError]=useState('');
 importRef.current=onImport;
 const stop=(discard=false)=>{
  const s=session.current;if(!s)return;
  s.discard=s.discard||discard;window.clearInterval(s.timer);
  if(s.recorder.state!=='inactive')s.recorder.stop();
  release(s.stream);
 };
 useEffect(()=>{
  alive.current=true;
  const background=()=>{if(session.current){stop(true);if(alive.current)setError('Recording cancelled because Flint left the foreground.')}};
  const hidden=()=>{if(document.hidden)background()};
  document.addEventListener('visibilitychange',hidden);window.addEventListener('flint:background',background);
  return()=>{alive.current=false;stop(true);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('flint:background',background)};
 },[]);
 const begin=async()=>{
  if(opening.current||session.current||disabled||state!=='idle')return;
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setError('Voice recording is not supported on this device.');return}
  opening.current=true;setState('requesting');setError('');setSeconds(0);
  let stream:MediaStream|undefined;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
   if(!alive.current||document.hidden){release(stream);if(alive.current)setState('idle');return}
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   const recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
   const s:Session={stream,recorder,chunks:[],bytes:0,started:performance.now(),timer:0,discard:false};
   session.current=s;
   recorder.ondataavailable=e=>{
    if(s.discard||!e.data.size)return;
    s.bytes+=e.data.size;
    if(s.bytes>MAX_BYTES){s.discard=true;if(alive.current)setError('Recording exceeds the memory limit.');stop(true);return}
    s.chunks.push(e.data);
   };
   recorder.onerror=()=>{s.discard=true;if(alive.current)setError('Microphone recording failed.');stop(true)};
   recorder.onstop=async()=>{
    window.clearInterval(s.timer);release(s.stream);
    if(session.current===s)session.current=null;
    if(!alive.current)return;
    if(s.discard){setState('idle');return}
    setState('saving');
    try{
     const blob=new Blob(s.chunks,{type:recorder.mimeType||s.chunks[0]?.type||'audio/webm'});
     if(!blob.size)throw Error('No audio was recorded.');
     // WAV contains an explicit duration and is compatible with the existing audio timeline.
     const buffer=await decodeAudio(await blob.arrayBuffer());
     if(!alive.current||document.hidden)return;
     const wav=encodeWav(buffer);
     await importRef.current(new File([wav],'Voiceover '+new Date().toISOString().replace(/[:.]/g,'-')+'.wav',{type:'audio/wav'}));
    }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not save voiceover.')}
    finally{if(alive.current)setState('idle')}
   };
   recorder.start(250);setState('recording');
   s.timer=window.setInterval(()=>{const elapsed=Math.floor((performance.now()-s.started)/1000);if(alive.current)setSeconds(Math.min(elapsed,MAX_SECONDS));if(elapsed>=MAX_SECONDS)stop()},250);
  }catch(e){if(stream)release(stream);session.current=null;if(alive.current){setState('idle');setError(e instanceof DOMException&&e.name==='NotAllowedError'?'Microphone permission denied. Allow microphone access in Android Settings to record.':e instanceof Error?e.message:'Microphone unavailable.')}}finally{opening.current=false}
 };
 return <div className="inspect-section">
  <button className="wide-btn" type="button" disabled={state==='requesting'||state==='saving'||(!!disabled&&state!=='recording')} onClick={()=>state==='recording'?stop():void begin()}>
   {state==='recording'?<Square size={15}/>:<Mic size={15}/>} {state==='recording'?'Stop recording · '+seconds+'s':state==='requesting'?'Requesting microphone…':state==='saving'?'Adding voiceover…':'Record voiceover'}
  </button>
  {state==='recording'&&<button type="button" onClick={()=>stop(true)}>Discard recording</button>}
  {error&&<small role="alert">{error}</small>}
  {state==='recording'&&<small role="status">Recording locally · up to {MAX_SECONDS} seconds</small>}
 </div>
}
