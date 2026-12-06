import {groupRows} from './groupHierarchy';
import React,{memo,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Eye,EyeOff,Lock,Unlock,Volume2,MoreHorizontal,Video,Image,Music,Type,Shapes,Camera,Layers,Move,Diamond,AudioLines,ChevronRight,ChevronDown} from 'lucide-react';
import {usePhoneTimeline,PhoneClipThumbnail} from './mobileWorkspace';
import {moveLayers,trimLayer,snapFrame,magneticDelta,linkedSelection} from './timelineEdits';
import {visibleRulerTicks} from './editingUX';
import type {Layer,Project} from './workspace';

export type TimelineActions={
  select:(id:string,multi?:boolean)=>void; seek:(n:number)=>void; inspect:()=>void;
  edit:(fn:(p:Project)=>Project)=>void; zoom:(n:number)=>void;
  transition:(uid:string,duration?:number)=>void;
  media:(l:Layer)=>HTMLVideoElement|HTMLImageElement|undefined;
  marker:(id:string,remove?:boolean)=>void;
};
type Props={collapsed:ReadonlySet<string>;onToggleGroup:(id:string)=>void;project:Project;selected:string;selectedIds:string[];zoom:number;multi:boolean;
  snap:boolean;magnetic:boolean;beatFrames:number[];snapBeats:number[];epoch:number;phone:boolean;actions:TimelineActions};
const icon=(kind:Layer['kind'])=>({video:Video,image:Image,audio:Music,text:Type,shape:Shapes,camera:Camera,group:Layers,comp:Layers,null:Move,particle:Shapes,adjustment:Layers}[kind]);
const fmt=(n:number,fps:number)=>`${Math.floor(n/fps)}s : ${n%fps}`;
const pathCache=new WeakMap<number[],string>();
function wave(peaks:number[]){
  let d=pathCache.get(peaks);if(d)return d;
  d='M0 20';for(let i=0;i<peaks.length;i++)d+=`L${i/Math.max(1,peaks.length-1)*900} ${20-peaks[i]*18}`;
  for(let i=peaks.length-1;i>=0;i--)d+=`L${i/Math.max(1,peaks.length-1)*900} ${20+peaks[i]*18}`;
  pathCache.set(peaks,d+'Z');return d+'Z';
}

/** Playback updates only the playhead DOM node. Static tracks subscribe to document,
 * selection and viewport changes, not to the composition's animation-frame state. */
export const TimelineTracks=memo(function TimelineTracks(p:Props){
  const {project,selected,selectedIds,zoom,actions}=p,{fps}=project,px=4*zoom,total=Math.round(project.duration*fps);
  const scroll=useRef<HTMLDivElement>(null),sidebar=useRef<HTMLDivElement>(null);
  const [view,setView]=useState({x:0,y:0,w:1000,h:260});
  const viewRaf=useRef(0);
  const measureView=(el:HTMLDivElement)=>{const next={x:el.scrollLeft,y:el.scrollTop,w:el.clientWidth,h:el.clientHeight};setView(old=>old.x===next.x&&old.y===next.y&&old.w===next.w&&old.h===next.h?old:next)};
  const [context,setContext]=useState<string|null>(null);
  const renders=useRef(0);renders.current++;
  const row=p.phone?52:48,ruler=28,overscan=3;
  const rows=useMemo(()=>groupRows(project.layers,p.collapsed),[project.layers,p.collapsed]);
  const start=Math.min(rows.length,Math.max(0,Math.floor((view.y-ruler)/row)-overscan));
  const end=Math.min(rows.length,Math.ceil((view.y+view.h)/row)+overscan);
  const visible=rows.slice(start,end).map(r=>r.layer);const rowById=new Map(rows.slice(start,end).map(r=>[r.layer.id,r]));
  const playhead=()=>Number(scroll.current?.querySelector<HTMLElement>('.playhead')?.dataset.frame||0);
  const targets=(exclude:string[])=>[0,total,playhead(),...(project.markers||[]).map(m=>m.frame),
    ...project.layers.filter(l=>!exclude.includes(l.id)).flatMap(l=>[l.start,l.start+l.duration])];
  const snap=(n:number,exclude=[selected])=>p.snapBeats.length?snapFrame(n,p.snapBeats,5):p.snap?snapFrame(n,targets(exclude),8/px):n;
  const ids=(id:string)=>linkedSelection(project.layers,selectedIds.includes(id)?selectedIds:[id]);
  const snapMove=(id:string,n:number)=>{const l=project.layers.find(l=>l.id===id);if(!l)return n;return p.magnetic&&(p.snap||p.snapBeats.length)?l.start+magneticDelta(project.layers,ids(id),n-l.start,p.snapBeats.length?p.snapBeats:targets(ids(id)),p.snapBeats.length?5:8/px):snap(n,ids(id))};
  const edit=(id:string,patch:Partial<Layer>)=>actions.edit(doc=>{
    const layer=doc.layers.find(l=>l.id===id);if(!layer||layer.locked)return doc;
    if(patch.start!==undefined&&patch.duration===undefined)
      return {...doc,layers:moveLayers(doc.layers,ids(id),patch.start-layer.start,fps,total)};
    const edge=patch.start!==undefined?'start':'end';
    const boundary=edge==='start'?patch.start!:layer.start+(patch.duration??layer.duration);
    return {...doc,layers:doc.layers.map(l=>l.id===id?trimLayer(l,edge,boundary,fps,total):l)};
  });
  const touch=usePhoneTimeline({enabled:true,project,selected,zoom,setZoom:actions.zoom,
    select:id=>actions.select(id,p.multi),seek:actions.seek,snap,snapMove,inspect:actions.inspect,edit,transition:actions.transition});
  useLayoutEffect(()=>{
    const el=scroll.current;if(!el)return;
    const measure=()=>measureView(el);
    measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>{observer.disconnect();cancelAnimationFrame(viewRaf.current);viewRaf.current=0};
  },[]);
  useEffect(()=>{
    const el=scroll.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();
      const local=e.clientX-el.getBoundingClientRect().left,anchor=(el.scrollLeft+local)/px;
      const z=Math.max(.4,Math.min(4,zoom*Math.exp(-e.deltaY*.002)));
      actions.zoom(z);requestAnimationFrame(()=>{el.scrollLeft=anchor*4*z-local});
    };
    el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
  },[zoom]);
  const skipClick=useRef(false);
  const transitionCleanup=useRef<()=>void>(()=>{});
  const drag=useRef<{id:string;edge?:'start'|'end';x:number;left:string;width:string;node:HTMLElement;patch?:Partial<Layer>;moved:boolean}|null>(null);
  const cancel=()=>{const g=drag.current;if(g){g.node.style.left=g.left;g.node.style.width=g.width}drag.current=null};
  useEffect(()=>()=>{cancel();transitionCleanup.current()},[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){cancel();setContext(null)}};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);
  const pointerDown=(e:React.PointerEvent<HTMLDivElement>,l:Layer,edge?:'start'|'end')=>{
    if(e.pointerType==='touch'||e.button!==0)return;
    e.stopPropagation();skipClick.current=false;if(l.locked)return;
    if(!selectedIds.includes(l.id)){actions.select(l.id,e.shiftKey||e.metaKey||e.ctrlKey);skipClick.current=true}
    const node=e.currentTarget.closest<HTMLElement>('.clip-block')!;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:l.id,edge,x:e.clientX,node,left:node.style.left,width:node.style.width,moved:false};
  };
  const pointerMove=(e:React.PointerEvent<HTMLDivElement>,l:Layer)=>{
    const g=drag.current;if(!g||g.id!==l.id)return;
    const delta=Math.round((e.clientX-g.x)/px);if(Math.abs(e.clientX-g.x)<3&&!g.moved)return;g.moved=true;
    if(g.edge){
      const n=snap((g.edge==='start'?l.start:l.start+l.duration)+delta);
      const next=trimLayer(l,g.edge,n,fps,total);g.patch={start:next.start,duration:next.duration};
      // End trim must not be confused with a start trim at commit.
      if(g.edge==='end')delete g.patch.start;
      g.node.style.left=`${next.start*px}px`;g.node.style.width=`${Math.max(24,next.duration*px)}px`;
    }else{
      const candidate=snapMove(l.id,l.start+delta);
      const next=moveLayers(project.layers,ids(l.id),candidate-l.start,fps,total).find(x=>x.id===l.id)!;
      g.patch={start:next.start};g.node.style.left=`${next.start*px}px`;
    }
  };
  const pointerUp=(e:React.PointerEvent<HTMLDivElement>,l:Layer)=>{
    const g=drag.current;if(!g)return;e.stopPropagation();const patch=g.patch;cancel();if(g.moved)skipClick.current=true;if(g.moved&&patch)edit(l.id,patch);
  };
  const trimKey=(e:React.KeyboardEvent,l:Layer,edge:'start'|'end')=>{
    if(l.locked)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();e.stopPropagation();
      const boundary=(edge==='start'?l.start:l.start+l.duration)+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:1);
      actions.edit(doc=>({...doc,layers:doc.layers.map(x=>x.id===l.id?trimLayer(x,edge,boundary,fps,total):x)}));
    }
  };
  const height=rows.length*row;
  const ticks=visibleRulerTicks(total,fps,px,view.x,view.w);
  return <div className="timeline-body" data-timeline-renders={renders.current} data-rendered-rows={visible.length}>
    <div className="track-sidebar" ref={sidebar}><div className="ruler-space">TRACK</div>
      <div style={{height:Math.min(start,rows.length)*row}}/>
      {visible.map(l=><div key={l.id} role="button" tabIndex={0} aria-label={`Select layer ${l.name}`}
        aria-pressed={selectedIds.includes(l.id)} data-kind={l.kind} className={'track-name '+(selected===l.id?'selected':'')} style={{height:row,minHeight:row}}
        draggable={!l.locked} onDragStart={e=>e.dataTransfer.setData('text/flint-layer',l.id)}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{
          const id=e.dataTransfer.getData('text/flint-layer');
          if(!id||l.locked)return;actions.edit(doc=>{const layers=[...doc.layers],a=layers.findIndex(x=>x.id===id),b=layers.findIndex(x=>x.id===l.id);
            if(a<0||b<0||layers[a].parentId!==layers[b].parentId||layers.slice(Math.min(a,b),Math.max(a,b)+1).some(x=>x.locked))return doc;const [item]=layers.splice(a,1);layers.splice(b,0,item);return {...doc,layers}});
        }}
        onClick={e=>actions.select(l.id,e.shiftKey||e.metaKey||e.ctrlKey||p.multi)}
        onKeyDown={e=>{if((e.target as HTMLElement)!==e.currentTarget)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();actions.select(l.id,e.shiftKey||p.multi)}}}>
        <button aria-label={`${l.visible?'Hide':'Show'} ${l.name}`} onClick={e=>{e.stopPropagation();actions.edit(doc=>({...doc,layers:doc.layers.map(x=>x.id===l.id?{...x,visible:!x.visible}:x)}))}}>{l.visible?<Eye size={13}/>:<EyeOff size={13}/>}</button>
        <button aria-label={`${l.locked?'Unlock':'Lock'} ${l.name}`} onClick={e=>{e.stopPropagation();actions.edit(doc=>({...doc,layers:doc.layers.map(x=>x.id===l.id?{...x,locked:!x.locked}:x)}))}}>{l.locked?<Lock size={12}/>:<Unlock size={12}/>}</button>
        {l.kind==='audio'&&<button aria-label={`${l.muted?'Unmute':'Mute'} ${l.name}`} onClick={e=>{e.stopPropagation();actions.edit(doc=>({...doc,layers:doc.layers.map(x=>x.id===l.id?{...x,muted:!x.muted}:x)}))}}><Volume2 size={12}/></button>}
        <span className="group-indent" aria-hidden="true" style={{width:Math.min(3,rowById.get(l.id)?.depth||0)*6}}/>{l.kind==='group'&&!!rowById.get(l.id)?.childCount&&<button className="group-disclosure" aria-label={(p.collapsed.has(l.id)?'Expand ':'Collapse ')+l.name} aria-expanded={!p.collapsed.has(l.id)} onClick={e=>{e.stopPropagation();p.onToggleGroup(l.id)}}>{p.collapsed.has(l.id)?<ChevronRight size={16}/>:<ChevronDown size={16}/>}</button>}<span className="track-kind" data-kind={l.kind}>{React.createElement(icon(l.kind),{size:14})}</span><span className="track-title">{l.name}</span>
        {[[l.masks?.length,'MSK'],[l.trackMatte,'MTT'],[l.track,'TRK'],[l.stabilize,'STB'],[l.cornerPin,'PIN'],[l.kind==='comp','CMP'],[l.clipLink,'LNK']].map(([show,label])=>show?<span key={String(label)} className="clip-tag">{String(label)}</span>:null)}
        <button className="more-layer" aria-label={`Properties of ${l.name}`} onClick={e=>{e.stopPropagation();actions.select(l.id);actions.inspect()}}><MoreHorizontal size={13}/></button>
      </div>)}
      <div style={{height:Math.max(0,rows.length-end)*row}}/>
    </div>
    <div className="timeline-scroll" ref={scroll} {...touch}
      onScroll={e=>{const el=e.currentTarget;if(sidebar.current)sidebar.current.scrollTop=el.scrollTop;if(!viewRaf.current)viewRaf.current=requestAnimationFrame(()=>{viewRaf.current=0;if(el.isConnected)measureView(el)})}}
      onPointerDown={e=>{if(e.pointerType==='touch'||(e.target as HTMLElement).closest('.clip-block,button'))return;
        actions.seek(snap(Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left+e.currentTarget.scrollLeft)/px)))}}
      onKeyDown={e=>{if(e.key==='Escape'){cancel();setContext(null)}}}>
      <div className="timeline-inner" style={{width:Math.max(1600,total*px+40),minHeight:height+ruler}}>
        <div className="ruler">
          {p.beatFrames.filter(b=>b*px>=view.x-20&&b*px<=view.x+view.w+20).map(b=><i key={b} className="beat-tick" style={{left:b*px}}/>)}
          {ticks.map(t=><span className="ruler-label" key={t.frame} style={{left:t.frame*px}}>{t.label}</span>)}
          {(project.markers||[]).map(m=><button key={m.id} className="timeline-marker" style={{left:m.frame*px}} title={`${m.name} · ${fmt(m.frame,fps)} · right-click to remove`}
            aria-label={`Marker ${m.name}`} onPointerDown={e=>e.stopPropagation()} onClick={()=>actions.seek(m.frame)}
            onContextMenu={e=>{e.preventDefault();actions.marker(m.id,true)}} onKeyDown={e=>{if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopPropagation();actions.marker(m.id,true)}}}><Diamond size={12}/></button>)}
        </div>
        <div style={{height:start*row}}/>
        {visible.map(l=>{
          const inView=(l.start+l.duration)*px>=view.x-120&&l.start*px<=view.x+view.w+120;
          const offset=(l.audioOffset||0)/fps;
          return <div key={l.id} className="track-row" style={{height:row}}>
            {inView&&<div data-selected={selectedIds.includes(l.id)} data-layer-id={l.id} data-locked={l.locked} data-kind={l.kind}
              className={'clip-block '+(selected===l.id?'active':'')+(!l.visible?' dim':'')}
              style={{left:l.start*px,width:Math.max(24,l.duration*px)}}
              onClick={e=>{e.stopPropagation();if(skipClick.current){skipClick.current=false;return}if(!drag.current)actions.select(l.id,e.shiftKey||e.metaKey||e.ctrlKey||p.multi)}}
              onContextMenu={e=>{e.preventDefault();actions.select(l.id);setContext(l.id)}}
              onPointerDown={e=>pointerDown(e,l)} onPointerMove={e=>pointerMove(e,l)} onPointerUp={e=>pointerUp(e,l)} onPointerCancel={cancel} onLostPointerCapture={cancel}>
              {['image','video'].includes(l.kind)&&<PhoneClipThumbnail media={actions.media(l)} epoch={p.epoch}/>}
              {l.kind==='audio'&&!!l.peaks?.length&&<svg className="clip-wave" viewBox="0 0 900 40" preserveAspectRatio="none" aria-hidden="true">
                <path d={wave(l.peaks)} transform={l.audioDuration?`translate(${-offset/Math.max(.001,l.duration/fps)*900} 0) scale(${l.audioDuration/Math.max(.001,l.duration/fps)} 1)`:undefined}/></svg>}
              {l.kind==='audio'&&(l.fadeIn||0)>0&&<i className="clip-fade fade-in" style={{width:l.fadeIn!*px}}/>}
              {l.kind==='audio'&&(l.fadeOut||0)>0&&<i className="clip-fade fade-out" style={{width:l.fadeOut!*px}}/>}
              {l.kind==='audio'&&p.beatFrames.length>0&&(()=>{
                const hits=l.beatHits?.length?l.beatHits:(l.beats||[]).map(time=>({time,kind:'legacy' as const}));
                const markers:{frame:number;kind:string}[]=[];
                for(const hit of hits){
                  const frame=Math.round(l.start+hit.time*fps-(l.audioOffset||0));
                  if(frame<l.start||frame>=l.start+l.duration)continue;
                  const previous=markers[markers.length-1];
                  if(previous&&(frame-previous.frame)*px<3){if(previous.kind!==hit.kind)previous.kind='both';continue}
                  markers.push({frame,kind:hit.kind});
                }
                return markers.map(m=><i key={m.frame} className="clip-beat" data-beat-kind={m.kind} title={m.kind==='impact'?'Non-bass impact':m.kind==='bass'?'Bass hit':m.kind==='both'?'Bass + impact':'Beat'} style={{left:(m.frame-l.start)*px}}/>);
              })()}
              <span className="clip-name" title={l.name}>{l.locked&&<Lock size={11}/>} {l.kind==='audio'&&<AudioLines size={12} aria-hidden="true"/>}<span className="clip-name-text">{l.name}</span></span>
              {(project.transitions||[]).filter(t=>t.to===l.id).map(t=><button key={t.uid} data-transition-id={t.uid} className="transition-indicator"
                title="Drag to resize, click to edit" onPointerDown={e=>{if(e.pointerType==='touch')return;e.stopPropagation();
                  const sx=e.clientX,sd=t.duration,from=project.layers.find(x=>x.id===t.from),max=from?Math.max(1,Math.min(from.start+from.duration-l.start,l.duration)):sd;
                  let next=sd;const move=(ev:PointerEvent)=>{next=Math.max(1,Math.min(max,sd+Math.round((ev.clientX-sx)/px)))};
                  const stop=()=>{transitionCleanup.current();if(next!==sd)actions.transition(t.uid,next);else actions.transition(t.uid)};
                  const abort=()=>transitionCleanup.current();
                  transitionCleanup.current=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',abort)};
                  window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop,{once:true});window.addEventListener('pointercancel',abort,{once:true});
                }}>T</button>)}
              {[...l.keys,...(l.vectorKeys||[]),...(l.trimPath?.keys||[]),...(l.strokeStyle?.keys||[]),...(l.shapeFill?.keys||[]),...(l.shapeModifiers||[]).flatMap(m=>m.keys),...(l.motionPath?.keys||[]),...(l.audioKeys||[]),...(l.effects||[]).flatMap(fx=>fx.keys),...(l.masks||[]).flatMap(m=>[...m.keys,...(m.propertyKeys||[])]),...(l.cornerPin?.keys||[]),...(l.cameraLens?.keys||[])].filter(k=>k.frame>=l.start&&k.frame<l.start+l.duration).map((k,i)=><i key={i} className="diamond" style={{left:(k.frame-l.start)*px}} title={fmt(k.frame,fps)}/>)}
              <div className="clip-start-handle" role="slider" aria-label={`Trim start of ${l.name}`} aria-valuemin={0} aria-valuemax={l.start+l.duration-1}
                aria-valuenow={l.start} aria-disabled={l.locked} tabIndex={0} onKeyDown={e=>trimKey(e,l,'start')} onPointerDown={e=>pointerDown(e,l,'start')}/>
              <div className="clip-handle" role="slider" aria-label={`Trim end of ${l.name}`} aria-valuemin={1} aria-valuemax={total-l.start}
                aria-valuenow={l.duration} aria-disabled={l.locked} tabIndex={0} onKeyDown={e=>trimKey(e,l,'end')} onPointerDown={e=>pointerDown(e,l,'end')}/>
            </div>}
          </div>;
        })}
        <div style={{height:Math.max(0,rows.length-end)*row}}/>
        <div className="playhead" data-frame="0" style={{left:0}}><i/></div>
      </div>
    </div>
    {!project.layers.length&&<div className="timeline-empty" aria-hidden="true">Add media or a layer to begin</div>}
    {context&&<div className="timeline-context" role="menu" aria-label="Clip actions">
      <button role="menuitem" onClick={()=>{actions.inspect();setContext(null)}}>Properties</button>
      <button role="menuitem" onClick={()=>setContext(null)}>Close menu</button>
    </div>}
  </div>;
});
