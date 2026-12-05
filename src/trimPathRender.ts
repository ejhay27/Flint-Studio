import type {Layer} from './workspace';
import {readVectorContours} from './vectorPathImport';
import {evaluatedVectorPath} from './evaluatedVectorPath';
import {measureTrimGeometry,trimGeometryPath,trimAt,type TrimGeometry} from './trimPath';
const cache=new Map<string,TrimGeometry>();
export function trimmedLayerPath(layer:Layer,frame:number):string|undefined{
 if(!layer.trimPath?.enabled)return undefined;
 const values=trimAt(layer.trimPath,frame),data=evaluatedVectorPath(layer,frame);
 if(!data)return '';
 // Preserve closed contour joins and exact full geometry when fully revealed.
 if(Math.abs(values.end-values.start)>=100-1e-8)return data;
 if(Math.abs(values.end-values.start)<1e-8)return '';
 try{
  let g=cache.get(data);
  if(!g){const contours=readVectorContours(data);if(!contours)return '';g=measureTrimGeometry(contours);if(cache.size>=8)cache.delete(cache.keys().next().value!);cache.set(data,g)}
  return trimGeometryPath(g,values);
 }catch{return ''}
}
