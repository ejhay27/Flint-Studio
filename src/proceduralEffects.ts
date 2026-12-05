import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const tint=(initial:string)=>({key:'keyColor',label:'Tint',initial,type:'color' as const});
const strength=()=>n('strength','Strength',.65,0,1);
const frequency=(initial=8)=>n('frequency','Scale',initial,1,80,.1);
const speed=()=>n('speed','Evolution speed',.6,-4,4,.05);
const seed=()=>n('seed','Seed',1,0,100,1);
const amplitude=()=>n('amplitude','Displacement',.035,0,.2,.001);
export const PROCEDURAL_EFFECTS:EffectDefinition[]=[
 {id:'animated-fractal-noise',name:'Animated Fractal Noise',category:'Procedural',description:'Layered evolving value noise, useful for clouds and texture overlays.',shader:68,kinds,params:[strength(),frequency(),speed(),seed(),tint('#c3d8ed')]},
 {id:'ridged-noise',name:'Ridged Noise',category:'Procedural',description:'Sharp branching ridges formed from multiple inverted noise bands.',shader:69,kinds,params:[strength(),frequency(12),speed(),seed(),tint('#e1d9c1')]},
 {id:'voronoi-edges',name:'Voronoi Edges',category:'Procedural',description:'Moving cellular boundaries resembling cracks or crystalline networks.',shader:70,kinds,params:[strength(),frequency(9),speed(),n('width','Edge width',.065,.005,.35,.005),tint('#a6d5ff')]},
 {id:'domain-warp',name:'Domain Warp',category:'Distortion',description:'Coherent two-axis noise displacement that bends footage into flowing shapes.',shader:71,kinds,params:[amplitude(),frequency(5),speed(),seed()]},
 {id:'liquid-refraction',name:'Liquid Refraction',category:'Distortion',description:'Refracts footage through an evolving procedural height field.',shader:72,kinds,params:[amplitude(),frequency(9),speed(),n('detail','Ripple detail',.5,0,1)]},
 {id:'curl-distortion',name:'Curl Distortion',category:'Distortion',description:'Rotational noise flow creates swirling, fluid-like image deformation.',shader:73,kinds,params:[amplitude(),frequency(6),speed(),seed()]},
 {id:'marble-veins',name:'Marble Veins',category:'Procedural',description:'Turbulent waves create flowing stone-like veins and layered colors.',shader:74,kinds,params:[strength(),frequency(7),speed(),n('warp','Vein warp',3,0,12,.1),tint('#dcd1b9')]},
 {id:'procedural-caustics',name:'Procedural Caustics',category:'Lighting',description:'Animated intersecting light patterns suggest refracted water illumination.',shader:75,kinds,params:[strength(),frequency(11),speed(),n('sharpness','Sharpness',4,1,12,.1),tint('#a6e8ff')]},
];
export function proceduralVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=PROCEDURAL_EFFECTS.find(q=>q.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const q=v[p.key];return typeof q==='number'&&Number.isFinite(q)?Math.max(p.min??-1e6,Math.min(p.max??1e6,q)):Number(p.initial)});
 return [a[0],a[1],a[2],a[3]];
}
// Bounded four-octave value noise; only the selected shader branch runs.
export const PROCEDURAL_HELPERS=`
float flintHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float flintNoise(vec2 p){vec2 g=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(flintHash(g),flintHash(g+vec2(1.,0.)),f.x),mix(flintHash(g+vec2(0.,1.)),flintHash(g+vec2(1.)),f.x),f.y);}
float flintFractal(vec2 p){float v=0.,a=.5;for(int j=0;j<4;j++){v+=a*flintNoise(p);p=mat2(.8,-.6,.6,.8)*p*2.03+vec2(13.1,7.3);a*=.5;}return v/.9375;}
float flintHeight(vec2 q,float detail){return mix(flintNoise(q),flintFractal(q),detail);}
vec2 flintDrift(float t){return vec2(t*.37,-t*.21);}
vec4 flintWarpSample(vec2 uv){vec4 v=texture2D(map,clamp(uv,vec2(0.),vec2(1.)));v.a*=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);return v;}
`;
export const PROCEDURAL_SHADER=`
else if(t==68||t==69){
 vec2 q=baseUv*p.y+flintDrift(flintFrame*p.z)+vec2(p.w*1.37,p.w*.71);
 float v=flintFractal(q);
 if(t==69){v=0.;float a=.5;for(int j=0;j<4;j++){float ridge=1.-abs(flintNoise(q)*2.-1.);v+=a*ridge*ridge;q=q*2.07+vec2(3.1,9.2);a*=.5;}v/=.9375;}
 vec3 ink=flintEffectColors[i];c.rgb=mix(c.rgb,ink*v,clamp(p.x,0.,1.));
}else if(t==70){
 vec2 q=baseUv*p.y,cell=floor(q);float first=10.,second=10.;
 for(int xx=-1;xx<=1;xx++)for(int yy=-1;yy<=1;yy++){vec2 g=cell+vec2(float(xx),float(yy));vec2 site=.5+.42*sin(vec2(flintHash(g),flintHash(g+vec2(29.,8.)))*6.283185+flintFrame*p.z);float d=length(g+site-q);if(d<first){second=first;first=d;}else second=min(second,d);}
 float edge=1.-smoothstep(p.w*.5,p.w,second-first);c.rgb=mix(c.rgb,flintEffectColors[i],edge*p.x);
}else if(t==71){
 vec2 q=baseUv*p.y+flintDrift(flintFrame*p.z)+vec2(p.w*1.37,p.w*.71);
 vec2 d=vec2(flintFractal(q),flintFractal(q+vec2(17.3,4.8)))-.5;
 c=flintWarpSample(baseUv+d*p.x*2.);
}else if(t==72){
 vec2 q=baseUv*p.y+flintDrift(flintFrame*p.z);float e=.035;
 vec2 d=vec2(flintHeight(q+vec2(e,0.),p.w)-flintHeight(q-vec2(e,0.),p.w),flintHeight(q+vec2(0.,e),p.w)-flintHeight(q-vec2(0.,e),p.w))/(2.*e);
 c=flintWarpSample(baseUv+clamp(d,vec2(-1.),vec2(1.))*p.x);
}else if(t==73){
 vec2 q=baseUv*p.y+flintDrift(flintFrame*p.z)+vec2(p.w*1.37,p.w*.71);float e=.05;
 vec2 grad=vec2(flintNoise(q+vec2(e,0.))-flintNoise(q-vec2(e,0.)),flintNoise(q+vec2(0.,e))-flintNoise(q-vec2(0.,e)))/(2.*e);
 c=flintWarpSample(baseUv+clamp(vec2(grad.y,-grad.x),vec2(-1.),vec2(1.))*p.x);
}else if(t==74){
 vec2 q=baseUv*p.y+flintDrift(flintFrame*p.z);float v=.5+.5*sin(q.x*2.4+q.y*.75+flintFractal(q)*p.w);float vein=pow(v,3.);
 c.rgb=mix(c.rgb,mix(flintEffectColors[i]*.18,flintEffectColors[i],vein),p.x);
}else if(t==75){
 vec2 q=baseUv*p.y;float t0=flintFrame*p.z;float a=sin(q.x+sin(q.y*1.3+t0)*1.7+t0),b=sin(q.y+cos(q.x*1.2-t0)*1.5-t0);
 float light=pow(clamp(1.-abs(a*b),0.,1.),p.w);c.rgb=clamp(c.rgb+flintEffectColors[i]*light*p.x*.65,0.,1.);
}
`;
