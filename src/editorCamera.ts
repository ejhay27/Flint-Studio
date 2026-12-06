import {PerspectiveCamera,OrthographicCamera,Vector3,Euler} from 'three';
export type EditorView='perspective'|'front'|'top'|'side';
export type NavigationTool='orbit'|'pan'|'fly';
export type EditorPose={yaw:number;pitch:number;distance:number;target:[number,number,number]};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const defaultEditorPose=(height:number):EditorPose=>({yaw:0,pitch:0,distance:Math.max(10,height/(2*Math.tan(Math.PI/8))),target:[0,0,0]});
export function editorBasis(p:EditorPose,view:EditorView){
 const yaw=view==='side'?Math.PI/2:view==='front'||view==='top'?0:p.yaw,pitch=view==='top'?Math.PI/2:view==='front'||view==='side'?0:p.pitch;
 const outward=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
 const right=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 const up=new Vector3().crossVectors(outward,right).normalize();
 return {outward,right,up};
}
export function navigateEditor(p:EditorPose,view:EditorView,tool:NavigationTool,dx:number,dy:number,viewportHeight:number):EditorPose{
 if(![dx,dy,viewportHeight].every(Number.isFinite)||viewportHeight<=0)return p;
 if(tool==='orbit'&&view==='perspective')return {...p,yaw:((p.yaw-dx*.006)%(Math.PI*2)+Math.PI*2)%(Math.PI*2),pitch:clamp(p.pitch+dy*.006,-Math.PI*.495,Math.PI*.495)};
 const {outward,right,up}=editorBasis(p,view);
 const scale=2*p.distance*Math.tan(Math.PI/8)/viewportHeight;
 const target=new Vector3(...p.target);
 if(tool==='fly'&&view==='perspective')target.addScaledVector(right,dx*scale).addScaledVector(outward,dy*scale);
 else target.addScaledVector(right,-dx*scale).addScaledVector(up,dy*scale);
 return {...p,target:target.toArray().map(n=>clamp(n,-50000,50000)) as EditorPose['target']};
}
export function zoomEditor(p:EditorPose,factor:number):EditorPose{
 if(!Number.isFinite(factor)||factor<=0)return p;
 return {...p,distance:clamp(p.distance*factor,10,40000)};
}
export function makeEditorCamera(p:EditorPose,view:EditorView,aspect:number){
 const a=Math.max(.01,aspect),half=p.distance*Math.tan(Math.PI/8);
 const camera=view==='perspective'?new PerspectiveCamera(45,a,.1,100000):new OrthographicCamera(-half*a,half*a,half,-half,.1,100000);
 const basis=editorBasis(p,view),target=new Vector3(...p.target);
 camera.position.copy(target).addScaledVector(basis.outward,p.distance);
 camera.up.copy(basis.up);camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 return camera;
}
export const useShotCamera=(active:boolean,exporting:boolean,precision:boolean)=>active||exporting||precision;

/** Convert the independent perspective viewport to ordinary shot transform fields.
 * Caller must exclude parented or aim-constrained cameras. Lens remains unchanged. */
export function shotTransformFromEditor(p:EditorPose,width:number,height:number){
 const camera=makeEditorCamera(p,'perspective',width/height);
 const e=new Euler().setFromQuaternion(camera.quaternion,'XYZ'),degrees=180/Math.PI;
 return {x:camera.position.x/.8+width/2,y:-camera.position.y/.8+height/2,z:camera.position.z===0?Number.EPSILON:camera.position.z,rotationX:e.x*degrees,rotationY:e.y*degrees,rotation:-e.z*degrees};
}
