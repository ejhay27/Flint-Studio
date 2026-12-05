import {hasPresets} from './animationPresets';
import {hasExpressions} from './motionExpressions';
import type {Layer,Project} from './workspace';
export const BOOLEAN_OPERATIONS=['union','subtract','intersect','exclude','divide'] as const;
export type BooleanOperation=typeof BOOLEAN_OPERATIONS[number];
export type BooleanLink={operation:BooleanOperation;sourceIds:string[];sourceVisibility:boolean[]};
export type BooleanPathBuilder=(sources:Layer[],op:BooleanOperation,width:number,height:number)=>string;
export function validBooleanLink(value:unknown):value is BooleanLink{
 const b=value as BooleanLink;
 return !!b&&BOOLEAN_OPERATIONS.includes(b.operation)&&Array.isArray(b.sourceIds)&&b.sourceIds.length>=2&&b.sourceIds.length<=32&&b.sourceIds.every(id=>typeof id==='string')&&new Set(b.sourceIds).size===b.sourceIds.length&&Array.isArray(b.sourceVisibility)&&b.sourceVisibility.length===b.sourceIds.length&&b.sourceVisibility.every(v=>typeof v==='boolean');
}
export function validateBooleanSources(chosen:Layer[]){
 if(chosen.length<2||chosen.length>32||chosen.some(l=>l.kind!=='shape'||l.booleanLink||l.vectorClosed===false))throw Error('Select 2–32 independent closed vector shapes.');
 if(chosen.some(l=>l.parentId||l.keys.length||l.vectorKeys?.length||l.motionPath?.enabled||hasExpressions(l.motionExpressions)||hasPresets(l.animationPresets)||l.shapeModifiers?.some(m=>m.enabled)||l.rotationX||l.rotationY||l.z||l.extrusion||l.beatSync||l.trackAttach?.enabled||l.stabilize?.enabled))throw Error('Live Boolean paths require static, unparented 2D shapes.');
 if(chosen.some(l=>!l.vectorPath&&!['circle','ellipse','rectangle','rounded rectangle','star','triangle','polygon','diamond'].includes(l.shapeType||'ellipse')))throw Error('This primitive is not supported for Boolean paths.');
}
function signature(sources:Layer[],op:BooleanOperation,w:number,h:number){
 return JSON.stringify([op,w,h,sources.map(l=>[l.id,l.shapeType,l.cornerRoundness,l.vectorPath,l.x,l.y,l.scale,l.rotation])]);
}
export function refreshBooleanResults(project:Project,build:BooleanPathBuilder):Project{
 if(!project.layers.some(l=>l.booleanLink||l.compLayers?.length))return project;
 const byId=new Map(project.layers.map(l=>[l.id,l]));
 let changed=false;
 const layers=project.layers.map(l=>{
  let next=l;
  if(l.compLayers?.length){const sub=refreshBooleanResults({...project,layers:l.compLayers},build);if(sub.layers!==l.compLayers)next={...next,compLayers:sub.layers}}
  if(validBooleanLink(l.booleanLink)){
   let error:string|undefined,token:string|undefined,data:string|undefined;
   try{
    const sources=l.booleanLink.sourceIds.map(id=>byId.get(id));
    if(sources.some(s=>!s))throw Error('Source layer missing; last valid path retained.');
    const chosen=sources as Layer[];validateBooleanSources(chosen);
    token=signature(chosen,l.booleanLink.operation,project.width,project.height);
    if(token!==l.booleanSignature)data=build(chosen,l.booleanLink.operation,project.width,project.height)||'M0 0';
   }catch(e){error=e instanceof Error?e.message:String(e)}
   if(error!==l.booleanError||(!error&&token!==l.booleanSignature))next={...next,booleanError:error,...(!error?{booleanSignature:token,vectorPath:data??l.vectorPath}:{})};
  }
  if(next!==l)changed=true;return next;
 });
 return changed?{...project,layers}:project;
}
export function releaseBooleanResult(project:Project,id:string):Project{
 const result=project.layers.find(l=>l.id===id);
 if(!result||!validBooleanLink(result.booleanLink)||result.locked)return project;
 const link=result.booleanLink;
 const remaining=project.layers.filter(l=>l.id!==id);
 const inUse=new Set(remaining.flatMap(l=>validBooleanLink(l.booleanLink)?l.booleanLink.sourceIds:[]));
 return {...project,layers:remaining.map(l=>{const i=link.sourceIds.indexOf(l.id);return i>=0&&!inUse.has(l.id)?{...l,visible:link.sourceVisibility[i]}:l}),transitions:project.transitions?.filter(t=>t.from!==id&&t.to!==id)};
}
