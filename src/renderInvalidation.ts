import type {Layer} from './workspace';
/** Raster content only: transforms and compositor effects are evaluated separately.
 * Animated content is deliberately excluded rather than cached by guessed time. */
export function staticShapeRasterKey(l:Partial<Layer>):string{
 if(l.kind!=='shape'||l.visualizer||l.vectorKeys?.length||l.shapeFill?.keys?.length||
    l.shapeModifiers?.some(m=>m.enabled&&m.keys?.length)||l.trimPath?.enabled&&l.trimPath.keys?.length||
    l.strokeStyle?.keys?.length)return '';
 return JSON.stringify(['shape-raster-v1',l.shapeType,l.cornerRoundness,l.color,l.shapeFill,l.vectorPath,l.vectorClosed,l.vectorEasing,l.shapeModifiers,l.trimPath,l.strokeColor,l.strokeWidth,l.strokeStyle]);
}
/** No fusion for export or paths requiring an intermediate straight-alpha image.
 * Preview may avoid one 8-bit quantization round trip for straightforward layers. */
export function canFusePreviewPass(c:{offscreen:boolean;effects:boolean;dof:boolean;displacement:boolean;pin:boolean;mask:boolean;matte:boolean;motion:boolean;blend:string}){
 return !c.offscreen&&!c.effects&&!c.dof&&!c.displacement&&!c.pin&&!c.mask&&!c.matte&&!c.motion&&c.blend==='normal';
}

/** Cache only self-contained static shape precomps. Never cache video, audio,
 * fonts, external references, effects or animated descendants. The visibility
 * signature follows the existing Canvas2D nested renderer's timeline rules. */
export function staticCompositionRasterKey(root:Partial<Layer>,frame:number,width:number,height:number,transitionIds:ReadonlySet<string>,offscreen:boolean):string{
 if(offscreen||root.kind!=='comp'||!root.compLayers?.length||!Number.isFinite(frame)||!Number.isFinite(root.start))return '';
 let visited=0;const seen=new Set<string>(),visibility:boolean[]=[];
 const walk=(layers:Layer[],depth:number,offset:number):boolean=>{
  if(depth>8||!layers.length)return false;
  for(const l of layers){
   if(++visited>128||!l.id||seen.has(l.id)||transitionIds.has(l.id))return false;
   seen.add(l.id);
   if(!Number.isFinite(l.start)||!Number.isFinite(l.duration)||l.parentId||l.src||l.mediaId||l.keys?.length||
     l.motionPath?.enabled||l.motionExpressions||l.animationPresets||l.beatSync||l.frequencySync||l.trackAttach?.enabled||l.stabilize?.enabled||
     l.masks?.some(m=>m.enabled)||l.trackMatte||l.displacement?.enabled||l.cornerPin?.enabled||l.effects?.some(e=>e.enabled)||l.sourceOnly||
     l.layerBlur?.enabled||l.booleanLink)return false;
   visibility.push(l.visible&&frame>=l.start+offset&&frame<l.start+offset+l.duration);
   if(l.kind==='comp'){if(!l.compLayers||!walk(l.compLayers,depth+1,0))return false}
   else if(!staticShapeRasterKey(l))return false;
  }
  return true;
 };
 if(!walk(root.compLayers,1,root.start!))return '';
 const key=JSON.stringify(['static-comp-v1',width,height,root.start,visibility,root.compLayers]);
 return key.length<=128*1024?key:'';
}
