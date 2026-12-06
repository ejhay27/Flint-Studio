import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.65)=>n('strength','Strength',initial,0,1);
const start=(initial=600)=>n('start','Near distance (scene units)',initial,0,50000,10);
const range=(initial=1800)=>n('range','Depth range (scene units)',initial,1,50000,10);
const tint=(initial:string)=>({key:'keyColor',label:'Color',initial,type:'color' as const});
export const SPATIAL_EFFECTS:EffectDefinition[]=[
 {id:'depth-fog',name:'Depth Fog',category:'3D',description:'Blends fog color with visible surface pixels according to measured camera-space depth.',shader:108,kinds,params:[strength(),start(),range(),n('density','Density',1.5,.1,6,.1),tint('#abc3d8')]},
 {id:'atmospheric-perspective',name:'Atmospheric Perspective',category:'3D',description:'Reduces distant surface contrast and saturation while adding atmospheric color.',shader:109,kinds,params:[strength(),start(),range(),n('desaturation','Desaturation',.6,0,1),tint('#a3bcd9')]},
 {id:'depth-color-grade',name:'Depth Color Grade',category:'3D',description:'Applies a luminance-preserving color tint selectively to distant surfaces.',shader:110,kinds,params:[strength(),start(),range(),n('invert','Grade near surfaces',0,0,1,1),tint('#668dce')]},
 {id:'depth-slice',name:'Depth Slice',category:'3D',description:'Isolates a camera-space depth interval with a feathered near and far boundary.',shader:111,kinds,params:[strength(.75),start(800),range(1000),n('feather','Boundary feather',150,1,5000,10)]},
 {id:'depth-map-view',name:'Depth Map View',category:'3D',description:'Displays measured surface depth as a grayscale image with an adjustable distance range.',shader:112,kinds,params:[strength(.8),start(500),range(2600),n('invert','Reverse grayscale',0,0,1,1)]},
 {id:'depth-contours',name:'Depth Contours',category:'3D',description:'Draws colored contour bands at equal camera-space depth intervals.',shader:113,kinds,params:[strength(.7),n('interval','Depth interval',240,10,5000,10),n('width','Band width',.08,.005,.45,.005),n('offset','Depth offset',0,-5000,5000,10),tint('#76c5f7')]},
 {id:'depth-light-scatter',name:'Depth Light Scatter',category:'3D',description:'Approximate atmospheric light scattering on visible surfaces using depth and a directional screen-space light field. Not a ray-marched volume.',shader:114,kinds,params:[strength(.55),start(),range(),n('angle','Light direction',45,-180,180,1),tint('#ffdb9d')]},
];
export const isSpatialShader=(id:number)=>Number.isInteger(id)&&id>=108&&id<=114;
export function spatialVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=SPATIAL_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],x=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial),value=Math.max(p.min!,Math.min(p.max!,x));return p.key==='angle'?value*Math.PI/180:value});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
/** CPU reference for WebGL depth reconstruction. Values are scene units, not meters. */
export function reconstructDepth(z:number,near:number,far:number,perspective:boolean){
 if(![z,near,far].every(Number.isFinite)||near<=0||far<=near)return NaN;
 const d=Math.max(0,Math.min(1,z));
 return perspective?near*far/(far-(far-near)*d):near+(far-near)*d;
}
export function canUseSpatialDepth(c:{webgl2:boolean;camera:boolean;flattened:boolean;motionBlurred:boolean;slot:number}){
 return c.webgl2&&c.camera&&!c.flattened&&!c.motionBlurred&&c.slot===0;
}
export const SPATIAL_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec4 uParams;
uniform vec3 uColor;
uniform vec2 uClip;
uniform bool uPerspective;
uniform int uMode;
void main(){
 vec4 c=texture2D(tInput,vUv);float z=texture2D(tDepth,vUv).r;
 // A cleared depth pixel or non-depth-writing transparent pixel has no known surface.
 if(c.a<=.00001||z>=1.||uParams.x<=0.){gl_FragColor=c;return;}
 float d=uPerspective?uClip.x*uClip.y/max(.000001,uClip.y-(uClip.y-uClip.x)*z):mix(uClip.x,uClip.y,z);
 float amount=clamp(uParams.x,0.,1.);
 float depth=clamp((d-uParams.y)/max(1.,uParams.z),0.,1.);
 float y=dot(c.rgb,vec3(.2126,.7152,.0722));
 if(uMode==108){float f=1.-exp(-depth*uParams.w);c.rgb=mix(c.rgb,uColor,f*amount);}
 else if(uMode==109){vec3 distant=mix(c.rgb,vec3(y),uParams.w);distant=mix(distant,uColor,.65);c.rgb=mix(c.rgb,distant,depth*amount);}
 else if(uMode==110){float f=uParams.w>.5?1.-depth:depth;float ty=max(.001,dot(uColor,vec3(.2126,.7152,.0722)));c.rgb=mix(c.rgb,uColor*y/ty,amount*f);}
 else if(uMode==111){float lo=smoothstep(uParams.y-uParams.w,uParams.y,d),hi=1.-smoothstep(uParams.y+uParams.z,uParams.y+uParams.z+uParams.w,d);c.a*=mix(1.,lo*hi,amount);}
 else if(uMode==112){float gray=uParams.w>.5?1.-depth:depth;c.rgb=mix(c.rgb,vec3(gray),amount);}
 else if(uMode==113){float f=abs(fract((d+uParams.w)/max(1.,uParams.y))-.5)*2.;float line=1.-smoothstep(uParams.z*.5,uParams.z,f);c.rgb=mix(c.rgb,uColor,line*amount);}
 else if(uMode==114){vec2 dir=vec2(cos(uParams.w),sin(uParams.w));float field=clamp(.5+dot(vUv-.5,dir),0.,1.);float scatter=(1.-exp(-depth*2.))*field*field;c.rgb=mix(c.rgb,uColor,scatter*amount);}
 gl_FragColor=c;
}
`;
