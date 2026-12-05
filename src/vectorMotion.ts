import {contourPath,MAX_VECTOR_NODES,type VectorContour,type Point} from './vectorNodes';
import {ease} from './groupMotion';
export type VectorPathKey={frame:number;contours:VectorContour[]};
export const MAX_VECTOR_KEYS=120;
export const VECTOR_EASINGS=['Linear','Ease in','Ease out','Ease in out'] as const;
export function validContours(value:unknown):value is VectorContour[]{
 if(!Array.isArray(value)||!value.length||value.length>MAX_VECTOR_NODES)return false;
 let count=0;const point=(p:unknown):p is Point=>{const a=p as Point;return !!a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&Math.abs(a.x)<=100000&&Math.abs(a.y)<=100000};
 return value.every(c=>c&&typeof c.closed==='boolean'&&Array.isArray(c.nodes)&&c.nodes.length>=(c.closed?3:2)&&(count+=c.nodes.length)<=MAX_VECTOR_NODES&&c.nodes.every((n: any)=>n&&typeof n.smooth==='boolean'&&point(n.point)&&point(n.in)&&point(n.out)));
}
export function sameTopology(a:VectorContour[],b:VectorContour[]):boolean{
 return a.length===b.length&&a.every((c,i)=>c.closed===b[i].closed&&c.nodes.length===b[i].nodes.length);
}
export function normalizeVectorKeys(value:unknown):VectorPathKey[]|undefined{
 if(!Array.isArray(value)||!value.length||value.length>MAX_VECTOR_KEYS)return undefined;
 const keys=new Map<number,VectorPathKey>();
 for(const k of value){if(!k||!Number.isSafeInteger(k.frame)||Math.abs(k.frame)>10000000||!validContours(k.contours))return undefined;keys.set(k.frame,{frame:k.frame,contours:k.contours})}
 const result=[...keys.values()].sort((a,b)=>a.frame-b.frame);
 return result.every(k=>sameTopology(result[0].contours,k.contours))?result:undefined;
}
export function setVectorKey(keys:VectorPathKey[],frame:number,contours:VectorContour[]):VectorPathKey[]{
 if(!validContours(contours)||!Number.isSafeInteger(frame))throw Error('Invalid vector key.');
 if(keys.length&&!sameTopology(keys[0].contours,contours))throw Error('Path animation requires matching contours and anchor counts.');
 if(keys.length>=MAX_VECTOR_KEYS&&!keys.some(k=>k.frame===frame))throw Error('Maximum 120 path keys per layer.');
 return [...keys.filter(k=>k.frame!==frame),{frame,contours}].sort((a,b)=>a.frame-b.frame);
}
export function vectorContoursAt(keys:VectorPathKey[],frame:number,easing='Linear'):VectorContour[]|undefined{
 if(!keys.length)return undefined;if(frame<=keys[0].frame)return keys[0].contours;const last=keys[keys.length-1];if(frame>=last.frame)return last.contours;
 let lo=0,hi=keys.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(keys[mid].frame<=frame)lo=mid;else hi=mid}
 const a=keys[lo],b=keys[hi];if(frame===a.frame||!sameTopology(a.contours,b.contours))return a.contours;
 const t=ease((frame-a.frame)/(b.frame-a.frame),easing),mix=(a:Point,b:Point)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 return a.contours.map((c,i)=>({...c,nodes:c.nodes.map((n,j)=>{const m=b.contours[i].nodes[j];return{point:mix(n.point,m.point),in:mix(n.in,m.in),out:mix(n.out,m.out),smooth:n.smooth&&m.smooth}})}));
}
export function vectorPathAt(layer:{vectorPath?:string;vectorKeys?:VectorPathKey[];vectorEasing?:string},frame:number):string|undefined{
 const contours=layer.vectorKeys?.length?vectorContoursAt(layer.vectorKeys,frame,layer.vectorEasing):undefined;
 return contours?contours.map(contourPath).join(' '):layer.vectorPath;
}
