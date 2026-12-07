import {shiftLens} from './cameraLens';
import {shiftMaskAnimation} from './maskProperties';
import {trimSpeedRamp} from './retiming';
import type { Layer } from './workspace';

// Source in-points are frames, matching existing saved documents and audio.ts.
type TimedLayer = Layer & { inPoint?: number; trimStart?: number; speed?: number; rate?: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const shiftKeys = <T extends { frame: number }>(keys: T[], delta: number): T[] =>
  keys.map(key => ({ ...key, frame: key.frame + delta }));

export function shiftLayer(layer: Layer, delta: number): Layer {
  if (!delta) return layer;
  return {
    ...layer,
    start: layer.start + delta,
    keys: shiftKeys(layer.keys, delta),
    ...(layer.cameraLens&&{cameraLens:shiftLens(layer.cameraLens,delta)}),
    ...(layer.vectorKeys && {vectorKeys:shiftKeys(layer.vectorKeys,delta)}),
    ...(layer.trimPath && {trimPath:{...layer.trimPath,keys:shiftKeys(layer.trimPath.keys,delta)}}),
    ...(layer.motionPath && {motionPath:{...layer.motionPath,keys:shiftKeys(layer.motionPath.keys,delta)}}),
    ...(layer.shapeModifiers && {shapeModifiers:layer.shapeModifiers.map(m=>({...m,keys:shiftKeys(m.keys,delta)}))}),
    ...(layer.shapeFill && {shapeFill:{...layer.shapeFill,keys:shiftKeys(layer.shapeFill.keys||[],delta)}}),
    ...(layer.strokeStyle && {strokeStyle:{...layer.strokeStyle,keys:shiftKeys(layer.strokeStyle.keys,delta)}}),
    ...(layer.audioKeys && { audioKeys: shiftKeys(layer.audioKeys, delta) }),
    ...(layer.effects && { effects: layer.effects.map(effect => ({ ...effect, keys: shiftKeys(effect.keys, delta) })) }),
    ...(layer.masks && { masks: layer.masks.map(mask => shiftMaskAnimation(mask,delta)) }),
    ...(layer.cornerPin && { cornerPin: { ...layer.cornerPin, ...(layer.cornerPin.keys && { keys: shiftKeys(layer.cornerPin.keys, delta) }) } }),
    ...(layer.textAnimations && { textAnimations: layer.textAnimations.map(animation => ({ ...animation, start: animation.start + delta })) }),
    ...(layer.track && { track: { ...layer.track, start: layer.track.start + delta, end: layer.track.end + delta, frames: shiftKeys(layer.track.frames, delta) } }),
    ...(layer.stabilize && { stabilize: { ...layer.stabilize, frames: shiftKeys(layer.stabilize.frames, delta) } }),
  };
}

function sourceOffset(layer: TimedLayer): number {
  return Math.max(0, layer.kind === 'audio' ? layer.audioOffset ?? 0 : layer.inPoint ?? layer.trimStart ?? 0);
}

function sourceRate(layer: TimedLayer): number {
  const rate = layer.speed ?? layer.rate ?? 1;
  return layer.kind === 'video' && Number.isFinite(rate) && rate > 0 ? rate : 1;
}

function withSourceDelta(layer: TimedLayer, delta: number): Layer {
  if(layer.kind==='video'&&layer.speedRamp){const patch=trimSpeedRamp(layer.speedRamp,sourceOffset(layer),delta);return {...layer,...patch,...(layer.trimStart!==undefined&&{trimStart:patch.inPoint})}}
  const offset = Math.max(0, sourceOffset(layer) + delta * sourceRate(layer));
  if (layer.kind === 'audio') return { ...layer, audioOffset: offset };
  if (layer.kind === 'video') return {
    ...layer, inPoint: offset,
    ...(layer.trimStart !== undefined && { trimStart: offset }),
  } as TimedLayer;
  return layer;
}

/** Move unlocked selected clips by one shared, composition-bounded frame delta. */
export function moveLayers(layers: Layer[], ids: string[], deltaFrames: number, _fps: number, total: number): Layer[] {
  const selected = new Set(linkedSelection(layers,ids));
  if(layers.some(l=>selected.has(l.id)&&l.locked&&!!l.clipLink))return layers;
  const moving = layers.filter(layer => selected.has(layer.id) && !layer.locked);
  if (!moving.length || !Number.isFinite(deltaFrames) || !Number.isFinite(total)) return layers;
  const min = -Math.min(...moving.map(layer => layer.start));
  const max = Math.min(...moving.map(layer => total - layer.start - layer.duration));
  if (max < min) return layers;
  const delta = clamp(Math.round(deltaFrames), min, max);
  return layers.map(layer => selected.has(layer.id) && !layer.locked ? shiftLayer(layer, delta) : layer);
}

/** Trim visibility, not animation curves. Source offsets stay nonnegative. End is exclusive. */
export function trimLayer(layer: Layer, edge: 'start' | 'end', boundaryFrame: number, _fps: number, total: number): Layer {
  if (layer.locked || !Number.isFinite(boundaryFrame) || !Number.isFinite(total)) return layer;
  const end = layer.start + layer.duration;
  if (edge === 'end') {
    if (total < layer.start + 1) return layer;
    return { ...layer, duration: clamp(Math.round(boundaryFrame), layer.start + 1, total) - layer.start };
  }
  let min = 0;
  if (layer.kind === 'audio' || layer.kind === 'video') {
    min = layer.kind==='video'&&layer.speedRamp ? Math.max(min,layer.start) : Math.max(min, Math.ceil(layer.start - sourceOffset(layer) / sourceRate(layer)));
  }
  const max = Math.min(end - 1, total - 1);
  if (max < min) return layer;
  const start = clamp(Math.round(boundaryFrame), min, max);
  return { ...withSourceDelta(layer, start - layer.start), start, duration: end - start };
}

/** Keep every key on both halves: outside keys still determine interpolation at the cut. */
export function splitLayer(layer: Layer, frame: number, _fps: number, newId: string): Layer[] {
  if (layer.locked || !Number.isFinite(frame) || !newId || newId === layer.id) return [layer];
  const cut = Math.round(frame), end = layer.start + layer.duration;
  if (cut <= layer.start || cut >= end) return [layer];
  return [
    { ...layer, duration: cut - layer.start },
    { ...withSourceDelta(layer, cut - layer.start), id: newId, clipLink:undefined, start: cut, duration: end - cut },
  ];
}

/** Ripple translates surviving clips; it never cuts/resizes overlapping survivors. */
export function deleteLayers(layers: Layer[], ids: string[], ripple: boolean): Layer[] {
  const selected = new Set(ids);
  const deleted = layers.filter(layer => selected.has(layer.id) && !layer.locked);
  if (!deleted.length) return layers;
  const survivors = layers.filter(layer => !selected.has(layer.id) || layer.locked);
  if (!ripple) return survivors;
  const ranges: [number, number][] = [];
  for (const layer of [...deleted].sort((a, b) => a.start - b.start)) {
    const start = Math.max(0, layer.start), end = layer.start + layer.duration;
    if (end <= start) continue;
    const previous = ranges[ranges.length - 1];
    if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
    else ranges.push([start, end]);
  }
  return survivors.map(layer => layer.locked ? layer : shiftLayer(layer,
    -ranges.reduce((removed, [start, end]) => removed + Math.max(0, Math.min(layer.start, end) - start), 0)));
}

/** Nearest target within an inclusive threshold; ties choose the lower frame. */
export function snapFrame(frame: number, targets: number[], threshold: number): number {
  if (!Number.isFinite(frame) || !Number.isFinite(threshold) || threshold < 0) return frame;
  let best = frame, distance = Infinity;
  for (const target of targets) {
    if (!Number.isFinite(target)) continue;
    const next = Math.abs(target - frame);
    if (next <= threshold && (next < distance || (next === distance && target < best))) {
      best = target;
      distance = next;
    }
  }
  return best;
}

/** Move selected blocks by one row, preserving order; locked rows are barriers. */
export function reorderLayers(layers: Layer[], ids: string[], direction: -1 | 1): Layer[] {
  const selected = new Set(ids), result = [...layers];
  const movable = (layer: Layer) => selected.has(layer.id) && !layer.locked;
  for (let i = direction === -1 ? 1 : result.length - 2;
    direction === -1 ? i < result.length : i >= 0; i -= direction) {
    const adjacent = i + direction;
    if (movable(result[i]) && !result[adjacent].locked && !movable(result[adjacent])) {
      [result[i], result[adjacent]] = [result[adjacent], result[i]];
    }
  }
  return result;
}

/** Linked clips translate as a unit; their source times and absolute keys retain alignment. */
export function linkedSelection(layers:Layer[],ids:string[]):string[]{
 const selected=new Set(ids),links=new Set(layers.filter(l=>selected.has(l.id)&&l.clipLink).map(l=>l.clipLink));
 return layers.filter(l=>selected.has(l.id)||l.clipLink&&links.has(l.clipLink)).map(l=>l.id);
}
export function setClipLink(layers:Layer[],ids:string[],link:string|undefined):Layer[]{
 const chosen=layers.filter(l=>ids.includes(l.id));if(!chosen.length||chosen.some(l=>l.locked)||link&&chosen.length<2)return layers;
 const expanded=new Set(linkedSelection(layers,ids));if(layers.some(l=>expanded.has(l.id)&&l.locked))return layers;
 return layers.map(l=>expanded.has(l.id)?{...l,clipLink:link&&ids.includes(l.id)?link:undefined}:l);
}
/** Snap either edge of every moving clip, including linked members. */
export function magneticDelta(layers:Layer[],ids:string[],delta:number,targets:number[],threshold:number):number{
 if(!Number.isFinite(delta))return 0;const selected=new Set(linkedSelection(layers,ids));let best=delta,dist=Infinity;
 for(const l of layers)if(selected.has(l.id)&&!l.locked)for(const edge of [l.start,l.start+l.duration]){
 const at=edge+delta,snap=snapFrame(at,targets,threshold),d=Math.abs(snap-at);
 if(d>0&&(d<dist||d===dist&&snap-at<best-delta)){dist=d;best=delta+snap-at}
 // Already aligned edges are the strongest candidate, not an invitation to snap somewhere else.
 if(targets.some(t=>t===at))return delta;
 }return best;
}
function mediaEnd(l:Layer,fps:number):number|undefined{
 const sec=l.kind==='audio'?l.audioDuration:l.kind==='video'?l.videoSourceDuration:undefined;
 return typeof sec==='number'&&Number.isFinite(sec)&&sec>0?sec*fps:undefined;
}
function canTrim(l:Layer,edge:'start'|'end',boundary:number,fps:number,total:number){
 if(l.locked||l.clipLink)return undefined;
 const next=trimLayer(l,edge,boundary,fps,total);
 if((edge==='start'?next.start:next.start+next.duration)!==boundary)return undefined;
 if(l.kind==='audio'||l.kind==='video'){
 const limit=mediaEnd(l,fps);
 if(l.kind==='video'&&l.speedRamp&&boundary!==(edge==='start'?l.start:l.start+l.duration))return undefined;
 const extension=edge==='end'?next.duration>l.duration:next.start<l.start;
 if(extension&&limit===undefined)return undefined;
 if(limit!==undefined&&sourceOffset(next)+next.duration*sourceRate(next)>limit+1e-5)return undefined;
 }
 return next;
}
/** Slip source media without moving the clip or its timeline animation. */
export function slipLayer(l:Layer,delta:number,fps:number):Layer{
 if(l.locked||l.clipLink||!Number.isFinite(delta)||!['audio','video'].includes(l.kind)||l.kind==='video'&&l.speedRamp)return l;
 const limit=mediaEnd(l,fps);if(limit===undefined)return l;
 const max=limit-l.duration*sourceRate(l);if(max<0)return l;
 const shift=clamp(Math.round(delta)*sourceRate(l),-sourceOffset(l),max-sourceOffset(l));
 return withSourceDelta(l,shift/sourceRate(l));
}
/** Roll a shared boundary without changing the pair's combined span. */
export function rollEdit(layers:Layer[],aId:string,bId:string,frame:number,fps:number,total:number):Layer[]{
 const a=layers.find(l=>l.id===aId),b=layers.find(l=>l.id===bId);if(!a||!b||a.id===b.id||a.parentId!==b.parentId||a.start+a.duration!==b.start||!Number.isFinite(frame))return layers;
 const cut=Math.round(frame);if(cut<=a.start||cut>=b.start+b.duration)return layers;
 const left=canTrim(a,'end',cut,fps,total),right=canTrim(b,'start',cut,fps,total);if(!left||!right)return layers;
 return layers.map(l=>l.id===a.id?left:l.id===b.id?right:l);
}
/** End ripple trim translates later siblings together. Overlapping or locked/linked clips block the operation. */
export function rippleTrimEnd(layers:Layer[],id:string,frame:number,fps:number,total:number):Layer[]{
 const l=layers.find(x=>x.id===id);if(!l||!Number.isFinite(frame))return layers;
 const old=l.start+l.duration,next=canTrim(l,'end',Math.round(frame),fps,total);if(!next)return layers;
 const delta=next.start+next.duration-old;if(!delta)return layers;
 const siblings=layers.filter(x=>x.id!==id&&x.parentId===l.parentId);
 if(siblings.some(x=>x.start<old&&x.start+x.duration>l.start))return layers;
 const later=siblings.filter(x=>x.start>=old);
 if(later.some(x=>x.locked||x.clipLink||x.kind==='group'||x.start+delta<0||x.start+x.duration+delta>total))return layers;
 const ids=new Set(later.map(x=>x.id));return layers.map(x=>x.id===id?next:ids.has(x.id)?shiftLayer(x,delta):x);
}
