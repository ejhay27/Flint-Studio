import * as THREE from 'three';
import {lightAt,type LightingRig} from './lighting';
/** Small procedural studio/outdoor reflection textures, shared by renderer lifetime. */
const maps=new WeakMap<THREE.WebGLRenderer,Map<string,THREE.DataTexture>>();
function environment(renderer:THREE.WebGLRenderer,kind:'studio'|'outdoor'){
 let cache=maps.get(renderer);if(!cache){cache=new Map();maps.set(renderer,cache)}
 const hit=cache.get(kind);if(hit)return hit;
 const w=128,h=64,px=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/w,v=y/h;let r=0,g=0,b=0;
 if(kind==='studio'){const glow=(a:number,c:number,s:number)=>Math.exp(-((u-a)**2+(v-c)**2)/s);const k=.08+.88*glow(.25,.35,.018)+.72*glow(.75,.32,.012)+.45*glow(.5,.12,.025);r=k;g=k*.98;b=k*.95}
 else{const sky=Math.max(0,1-v*2),sun=Math.exp(-((u-.25)**2+(v-.22)**2)/.002);r=.24+.45*sky+.7*sun;g=.27+.55*sky+.65*sun;b=.3+.65*sky+.5*sun;if(v>.5){r=.3;g=.26;b=.2}}
 const i=(y*w+x)*4;px[i]=Math.min(255,r*255);px[i+1]=Math.min(255,g*255);px[i+2]=Math.min(255,b*255);px[i+3]=255}
 const t=new THREE.DataTexture(px,w,h);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;cache.set(kind,t);return t;
}
export function disposeLightingEnvironment(renderer:THREE.WebGLRenderer){maps.get(renderer)?.forEach(t=>t.dispose());maps.delete(renderer)}
export function installLighting(scene:THREE.Scene,renderer:THREE.WebGLRenderer,rig:LightingRig|undefined,frame:number,width:number,height:number,mobile:boolean){
 const lights:THREE.Light[]=[];const add=(l:THREE.Light)=>{scene.add(l);lights.push(l)};
 if(!rig?.enabled){add(new THREE.AmbientLight(0xffffff,1.2));const l=new THREE.DirectionalLight(0xffffff,1.3);l.position.set(-200,-300,900);l.castShadow=true;add(l)}
 else{
 add(new THREE.AmbientLight(rig.ambientColor,rig.ambient));
 if(rig.hemisphere>0)add(new THREE.HemisphereLight(rig.ambientColor,rig.groundColor,rig.hemisphere));
 if(rig.environment!=='none'){scene.environment=environment(renderer,rig.environment);scene.environmentIntensity=rig.reflection}
 if(rig.fog>0)scene.fog=new THREE.FogExp2(rig.fogColor,rig.fog);
 let shadowCount=0;
 for(const def of rig.lights.filter(l=>l.enabled).slice(0,6)){const v=lightAt(def,frame);if(v.intensity<=0)continue;
 const l=def.kind==='point'?new THREE.PointLight(def.color,v.intensity,v.distance,2):def.kind==='spot'?new THREE.SpotLight(def.color,v.intensity,v.distance,v.angle*Math.PI/180,v.penumbra,2):new THREE.DirectionalLight(def.color,v.intensity);
 l.position.set(v.x,v.y,v.z);
 if(l instanceof THREE.DirectionalLight||l instanceof THREE.SpotLight){l.target.position.set(v.tx,v.ty,v.tz);scene.add(l.target)}
 // Point shadows require six passes; reserve the mobile budget for one directional/spot map.
 if(def.shadow&&shadowCount<1&&!(l instanceof THREE.PointLight)){shadowCount++;l.castShadow=true;const size=Math.min(mobile?512:1024,rig.shadowSize);l.shadow.mapSize.set(size,size);l.shadow.bias=-.0002;l.shadow.normalBias=1;l.shadow.camera.near=.1;l.shadow.camera.far=Math.max(5000,Math.hypot(v.x,v.y,v.z)*2);if(l instanceof THREE.DirectionalLight){const span=Math.max(width,height)*.65;l.shadow.camera.left=-span;l.shadow.camera.right=span;l.shadow.camera.top=span;l.shadow.camera.bottom=-span;l.shadow.camera.updateProjectionMatrix()}}
 add(l);
 }}
 return ()=>{for(const l of lights){if(l instanceof THREE.DirectionalLight||l instanceof THREE.SpotLight||l instanceof THREE.PointLight)l.shadow.dispose();l.dispose()}};
}
