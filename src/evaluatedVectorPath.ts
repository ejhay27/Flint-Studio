import type {Layer} from './workspace';
import {contourPath} from './vectorNodes';
import {readVectorContours} from './vectorPathImport';
import {vectorContoursAt,vectorPathAt} from './vectorMotion';
import {applyShapeModifiers} from './shapeModifiers';
const parsed=new Map<string,ReturnType<typeof readVectorContours>>();
const results=new Map<string,string>();
export function evaluatedVectorPath(l:Layer,frame:number):string|undefined{
 const base=vectorPathAt(l,frame);if(!base||!l.shapeModifiers?.some(m=>m.enabled))return base;
 const key=JSON.stringify([base,l.shapeModifiers,l.shapeModifiers.some(m=>m.enabled&&m.keys.length)?frame:0]);const old=results.get(key);if(old!==undefined)return old;
 try{
  let contours=l.vectorKeys?.length?vectorContoursAt(l.vectorKeys,frame,l.vectorEasing):parsed.get(base);
  if(!contours){contours=readVectorContours(base);if(parsed.size>=6)parsed.delete(parsed.keys().next().value!);parsed.set(base,contours)}
  const result=applyShapeModifiers(contours,l.shapeModifiers,frame).map(contourPath).join(' ');if(results.size>=6)results.delete(results.keys().next().value!);results.set(key,result);return result;
 }catch{return base}
}
