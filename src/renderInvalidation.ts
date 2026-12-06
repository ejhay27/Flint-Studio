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
