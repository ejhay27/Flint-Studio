import {PaperScope} from 'paper';
import {MAX_VECTOR_NODES,type VectorContour} from './vectorNodes';
/** Read existing SVG paths (including converted text and baked Boolean paths)
 * without dropping contours or changing their winding. */
export function readVectorContours(data:string):VectorContour[]{
 if(data.length>180000)throw Error('Path is too complex for the mobile node editor.');
 const scope=new PaperScope();scope.setup(new scope.Size(512,512));
 try{
  const shape=new scope.CompoundPath({pathData:data});
  const contours:VectorContour[]=shape.children.map(child=>{
   const path=child as unknown as {closed:boolean;segments:{point:{x:number;y:number};handleIn:{x:number;y:number};handleOut:{x:number;y:number}}[]};
   return {closed:path.closed,nodes:path.segments.map(s=>{
    const i=s.handleIn,o=s.handleOut,il=Math.hypot(i.x,i.y),ol=Math.hypot(o.x,o.y);
    return {point:{x:s.point.x,y:s.point.y},in:{x:i.x,y:i.y},out:{x:o.x,y:o.y},smooth:il>1e-6&&ol>1e-6&&Math.abs(i.x*o.y-i.y*o.x)/(il*ol)<.001&&i.x*o.x+i.y*o.y<0};
   })};
  });
  if(!contours.length||contours.some(c=>c.nodes.length<2)||contours.reduce((n,c)=>n+c.nodes.length,0)>MAX_VECTOR_NODES)throw Error('Path needs 2–256 editable anchors.');
  if(contours.some(c=>c.nodes.some(n=>[n.point,n.in,n.out].some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>100000||Math.abs(p.y)>100000))))throw Error('Invalid vector coordinates.');
  return contours;
 }finally{scope.project.remove()}
}
