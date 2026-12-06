import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.6)=>n('strength','Strength',initial,0,1);
const scale=(initial=8)=>n('scale','Scale',initial,2,40,.1);
const seed=()=>n('seed','Seed',1,0,100,1);
const tint=(initial:string)=>({key:'keyColor',label:'Edge color',initial,type:'color' as const});
export const DISTORTION_EFFECTS:EffectDefinition[]=[
 {id:'lattice-warp',name:'Lattice Warp',category:'Distortion',description:'Smooth procedural lattice deformation with independently adjustable grid size and displacement. Not an editable control-point mesh.',shader:90,kinds,params:[strength(),n('columns','Columns',6,2,24,1),n('rows','Rows',5,2,24,1),seed()]},
 {id:'faceted-glass',name:'Faceted Glass',category:'Distortion',description:'Refracts the layer through deterministic glass facets with adjustable optical dispersion.',shader:91,kinds,params:[strength(),scale(12),n('refraction','Refraction distance',.045,0,.15,.001),n('dispersion','Dispersion',.006,0,.025,.001)]},
 {id:'roughen-alpha',name:'Roughen Edges',category:'Distortion',description:'Perturbs only the alpha contour using coherent noise, retaining the interior image.',shader:92,kinds,params:[strength(.65),scale(24),n('radius','Edge distance',.015,.001,.07,.001),seed()]},
 {id:'noise-disintegrate',name:'Noise Disintegration',category:'Distortion',description:'Keyframe the dissolve progress to break the layer into irregular procedural fragments, with an optional colored edge.',shader:93,kinds,params:[n('strength','Dissolve progress',.35,0,1),scale(18),n('width','Edge width',.045,.001,.18,.001),seed(),tint('#ffc17e')]},
 {id:'prism-refraction',name:'Prism Refraction',category:'Optical',description:'Separates color channels through a directional periodic prism displacement.',shader:94,kinds,params:[strength(),n('offset','Dispersion distance',.024,0,.08,.001),n('angle','Prism angle',25,-180,180,1),scale(8)]},
 {id:'thermal-haze',name:'Thermal Haze',category:'Distortion',description:'Animated rising turbulent shimmer with a directional vertical falloff.',shader:95,kinds,params:[strength(.5),scale(13),n('amplitude','Displacement',.018,0,.08,.001),n('speed','Rise speed',1.1,-4,4,.05)]},
 {id:'accordion-fold',name:'Accordion Fold',category:'Distortion',description:'Alternating triangular folds compress the source along a rotated axis and add facet shading.',shader:96,kinds,params:[strength(),n('folds','Folds',8,2,28,1),n('angle','Axis angle',0,-180,180,1),n('shade','Fold shading',.25,0,.8)]},
 {id:'fragment-scatter',name:'Fragment Scatter',category:'Distortion',description:'Separates square image fragments using stable seeded offsets and transparent gaps.',shader:97,kinds,params:[strength(.45),scale(18),n('distance','Scatter distance',.12,0,.35,.001),seed()]},
];
export function distortionVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=DISTORTION_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],value=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial);const bounded=Math.max(p.min!,Math.min(p.max!,value));return p.key==='angle'?bounded*Math.PI/180:bounded});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
/** Blend straight-alpha samples in premultiplied space to avoid transparent RGB fringes. */
export const DISTORTION_HELPERS=`
vec4 flintDistMix(vec4 a,vec4 b,float t){float alpha=mix(a.a,b.a,t);vec3 rgb=mix(a.rgb*a.a,b.rgb*b.a,t);return vec4(alpha>1e-5?rgb/alpha:vec3(0.),alpha);}
vec2 flintLattice(vec2 q,float seed){vec2 cell=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec2 a=vec2(flintHash(cell+seed),flintHash(cell+seed+vec2(31.7,12.3)));
 vec2 b=vec2(flintHash(cell+vec2(1.,0.)+seed),flintHash(cell+vec2(32.7,12.3)+seed));
 vec2 c=vec2(flintHash(cell+vec2(0.,1.)+seed),flintHash(cell+vec2(31.7,13.3)+seed));
 vec2 d=vec2(flintHash(cell+vec2(1.)+seed),flintHash(cell+vec2(32.7,13.3)+seed));
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)*2.-1.;}
`;
export const DISTORTION_SHADER=`
else if(t>=90&&t<=97){
 float amount=clamp(p.x,0.,1.);
 if(amount>0.){
 if(t==90){
  vec2 grid=max(vec2(2.),p.yz),q=baseUv*grid;
  vec2 shift=flintLattice(q,p.w)*(.42/grid)*amount;
  c=flintWarpSample(baseUv+shift);
 }else if(t==91){
  vec2 q=baseUv*p.y,cell=floor(q);float nearest=10.;vec2 normal=vec2(0.);
  for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
   vec2 g=cell+vec2(float(j),float(k));
   vec2 site=g+vec2(flintHash(g+vec2(13.2,5.)),flintHash(g+vec2(27.,19.)));
   vec2 d=site-q;float len=dot(d,d);
   if(len<nearest){nearest=len;normal=d;}
  }
  vec2 uv=baseUv+normal*p.z*amount;
  vec4 mid=flintWarpSample(uv),r=flintWarpSample(uv+normal*p.w*amount),b=flintWarpSample(uv-normal*p.w*amount);
  mid.r=mix(mid.r,r.r,r.a);mid.b=mix(mid.b,b.b,b.a);c=mid;
 }else if(t==92){
  vec2 q=baseUv*p.y+vec2(p.w,13.);vec2 offset=flintLattice(q,p.w)*p.z*amount;
  vec4 v=flintWarpSample(baseUv+offset);
  c=flintDistMix(c,v,1.-smoothstep(.01,.2,abs(c.a-v.a)<.001?1.:min(c.a,v.a)));
 }else if(t==93){
  float noise=flintFractal(baseUv*p.y+vec2(p.w,13.1));
  float threshold=mix(-p.z,1.+p.z,amount);
  float coverage=smoothstep(threshold-p.z,threshold,noise);
  float edge=coverage*(1.-smoothstep(threshold,threshold+p.z,noise));
  c.rgb=mix(c.rgb,flintEffectColors[i],edge);c.a*=coverage;
 }else if(t==94){
  vec2 dir=vec2(cos(p.z),sin(p.z));float wave=sin(dot(baseUv-.5,dir)*p.w*6.283185);
  vec2 delta=dir*p.y*amount*wave;vec4 r=flintWarpSample(baseUv+delta),b=flintWarpSample(baseUv-delta);
  c.r=mix(c.r,r.r,r.a);c.b=mix(c.b,b.b,b.a);
 }else if(t==95){
  vec2 q=baseUv*p.y+vec2(0.,-flintFrame*p.w);
  float x=flintNoise(q)-.5,y=flintNoise(q+vec2(16.3,5.4))-.5;
  float fade=1.-smoothstep(.15,1.,baseUv.y);
  c=flintWarpSample(baseUv+vec2(x,y*.4)*p.z*amount*fade);
 }else if(t==96){
  vec2 dir=vec2(cos(p.z),sin(p.z)),q=baseUv-.5;
  float u=dot(q,dir)*p.y,f=fract(u),wave=(1.-abs(f*2.-1.))-.5;
  c=flintWarpSample(baseUv+dir*wave*amount*.7/p.y);
  c.rgb*=1.-p.w*amount*step(.5,f);
 }else if(t==97){
  vec2 q=baseUv*p.y,g=floor(q),f=fract(q);
  vec2 rnd=vec2(flintHash(g+vec2(p.w,7.)),flintHash(g+vec2(21.,p.w)))*2.-1.;
  vec2 uv=baseUv+rnd*p.z*amount;
  vec4 sampleColor=flintWarpSample(uv);
  float gap=amount*.2;sampleColor.a*=smoothstep(0.,gap+.001,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
  c=sampleColor;
 }
 }
}
`;
