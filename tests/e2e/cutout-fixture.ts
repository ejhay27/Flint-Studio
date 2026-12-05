import {readFileSync} from 'node:fs';
import {sceneMaskGlow} from './scenes';
/** NASA public-domain portrait of Eileen Collins via scikit-image v0.19.3.
 * This contour is hand-authored, not inferred by a model or a test-only renderer.
 * It is stored as ordinary ordered brush gestures, exactly like manual painting. */
export const portraitSource='data:image/jpeg;base64,'+readFileSync('tests/e2e/fixtures/astronaut.jpg').toString('base64');
const contour=[
 [191,25],[222,17],[257,27],[283,46],[298,74],[300,104],[289,126],[273,148],[270,171],[291,185],[304,216],[309,236],[329,245],[344,269],[353,303],[359,340],[366,354],[396,344],[429,346],[458,358],[482,382],[497,412],[506,456],[511,477],[511,512],[46,512],[27,477],[22,430],[23,380],[26,337],[40,291],[62,254],[88,232],[111,215],[114,187],[130,165],[151,153],[180,156],[182,136],[168,120],[156,101],[153,82],[158,61],[174,40],
];
export const portraitStrokes=Array.from({length:125},(_,i)=>18+i*4).flatMap(y=>{
 const xs:number[]=[];
 for(let i=0;i<contour.length;i++){
  const a=contour[i],b=contour[(i+1)%contour.length];
  if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]));
 }
 xs.sort((a,b)=>a-b);
 const out:any[]=[];for(let j=0;j+1<xs.length;j+=2)out.push({mode:'restore',size:5,hardness:1,points:[{x:xs[j],y},{x:xs[j+1],y}]});return out;
});
export function portraitMask(cut=false){return{
 id:'portrait-brush',name:'Brush cutout',shape:'path',enabled:true,inverted:false,mode:'add',type:'alpha',opacity:1,featherX:cut?1:0,featherY:cut?1:0,expansion:cut?-2:0,x:0,y:0,scale:1,rotation:0,
 points:[[0,0],[512,0],[512,512],[0,512]].map(([x,y])=>({x,y,ix:0,iy:0,ox:0,oy:0})),keys:[],closed:true,
 brush:{base:cut?0:1,strokes:cut?portraitStrokes:[]},
};}
export function portraitScene(cut=false,backdrop=false){
 const photo={...sceneMaskGlow.layers[0],id:'portrait',name:'Eileen Collins',kind:'image',src:portraitSource,x:256,y:256,scale:1/(.92*480/512),effects:[],masks:cut?[portraitMask(true)]:[]};
 const bg={...sceneMaskGlow.layers[0],id:'backdrop',name:'Slate background',kind:'shape',shapeType:'rectangle',color:'#546470',x:256,y:256,scale:5,effects:[],masks:[]};
 return{...sceneMaskGlow,name:'Portrait cutout',width:512,height:512,layers:backdrop?[bg,photo]:[photo]};
}
