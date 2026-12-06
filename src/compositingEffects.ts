import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','comp'];
const all=[...kinds,'adjustment'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.7)=>n('strength','Strength',initial,0,1);
const radius=(initial=.008)=>n('radius','Radius (normalized)',initial,.001,.05,.001);
const tint=(initial:string)=>({key:'keyColor',label:'Color',initial,type:'color' as const});
export const COMPOSITING_EFFECTS:EffectDefinition[]=[
 {id:'alpha-erode',name:'Alpha Erode',category:'Compositing',description:'Contracts coverage with a bounded neighborhood minimum, retaining source RGB.',shader:98,kinds,params:[strength(.75),radius()]},
 {id:'alpha-expand',name:'Alpha Expand',category:'Compositing',description:'Expands coverage and carries the strongest neighboring visible color into new pixels.',shader:99,kinds,params:[strength(.75),radius()]},
 {id:'alpha-feather',name:'Alpha Feather',category:'Compositing',description:'Softens coverage with an alpha-weighted neighborhood filter.',shader:100,kinds,params:[strength(.75),radius(.015)]},
 {id:'luminance-key',name:'Luminance Key',category:'Keying',description:'Removes dark or bright areas by luminance, with an adjustable threshold and soft edge.',shader:101,kinds,params:[strength(.75),n('threshold','Threshold',.35,0,1),n('softness','Softness',.12,.001,.5),n('invert','Remove bright instead',0,0,1,1)]},
 {id:'color-despill',name:'Color Despill',category:'Keying',description:'Suppresses excess chroma along a selected key-color axis without changing alpha.',shader:102,kinds:all,params:[strength(.8),n('balance','Luminance preservation',.8,0,1),n('threshold','Spill threshold',.03,0,.5),tint('#00ff00')]},
 {id:'edge-color-replace',name:'Edge Color Replace',category:'Compositing',description:'Replaces partially covered edge colors with neighboring opaque source colors.',shader:103,kinds,params:[strength(.8),radius(.012),n('threshold','Core alpha',.85,.2,1)]},
 {id:'energy-outline',name:'Energy Outline',category:'Compositing',description:'Creates a colored luminous alpha contour with optional evolving intensity variation.',shader:104,kinds,params:[strength(.75),radius(.015),n('speed','Evolution speed',1,0,5,.1),n('variation','Intensity variation',.35,0,1),tint('#62dfff')]},
 {id:'backdrop-light-wrap',name:'Backdrop Light Wrap',category:'Compositing',description:'Samples the actual accumulated layers beneath the foreground and wraps their colors into its inner alpha edge.',shader:105,kinds,params:[strength(.8),radius(.022),n('softness','Edge softness',.6,.05,1),n('gain','Light gain',1,0,2)]},
 {id:'alpha-levels',name:'Alpha Levels',category:'Compositing',description:'Remaps existing alpha with black and white points and gamma without altering source colors.',shader:106,kinds,params:[strength(.75),n('black','Black point',.1,0,.99),n('white','White point',.9,.01,1),n('gamma','Gamma',1,.2,4)]},
 {id:'alpha-outline',name:'Alpha Outline',category:'Compositing',description:'Adds a solid, controllable outline outside the existing alpha silhouette.',shader:107,kinds,params:[strength(.75),radius(.012),tint('#ffffff')]},
];
export const isBackdropWrap=(t:number)=>t===105;
export function compositingVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=COMPOSITING_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const x=v[p.key];return Math.max(p.min!,Math.min(p.max!,typeof x==='number'&&Number.isFinite(x)?x:Number(p.initial)))});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
export const COMPOSITING_HELPERS=`
vec4 flintAlphaSample(vec2 uv){
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
 return texture2D(map,uv);
}
`;
export const COMPOSITING_SHADER=`
else if((t>=98&&t<=104)||t==106||t==107){
 float amount=clamp(p.x,0.,1.);
 if(amount>0.){
 if(t==101){
  float y=dot(c.rgb,vec3(.2126,.7152,.0722));float keep=smoothstep(p.y-p.z*.5,p.y+p.z*.5,y);
  if(p.w>.5)keep=1.-keep;c.a*=mix(1.,keep,amount);
 }else if(t==102){
  vec3 lum=vec3(.2126,.7152,.0722),key=flintEffectColors[i];float y=dot(c.rgb,lum);
  vec3 axis=key-vec3(dot(key,lum));axis/=max(.00001,length(axis));
  float spill=max(0.,dot(c.rgb-vec3(y),axis)-p.z);
  vec3 corrected=c.rgb-axis*spill;corrected+=vec3((y-dot(corrected,lum))*p.y);
  c.rgb=mix(c.rgb,clamp(corrected,0.,1.),amount);
 }else if(t==106){
  float low=min(p.y,p.z-.001),high=max(p.z,low+.001);
  float a=pow(clamp((c.a-low)/(high-low),0.,1.),1./max(.2,p.w));c.a=mix(c.a,a,amount);
 }else{
  float minA=c.a,maxA=c.a,coverage=c.a;vec3 sum=c.rgb*c.a;vec4 strongest=c;
  for(int j=0;j<8;j++){
   float a=float(j)*.7853981634;vec2 offset=vec2(cos(a),sin(a))*p.y;
   vec4 s=flintAlphaSample(baseUv+offset);
   minA=min(minA,s.a);maxA=max(maxA,s.a);coverage+=s.a;sum+=s.rgb*s.a;
   if(s.a>strongest.a)strongest=s;
  }
  if(t==98)c.a=mix(c.a,minA,amount);
  else if(t==99){float a=mix(c.a,maxA,amount);float extra=max(0.,a-c.a);c.rgb=(c.rgb*c.a+strongest.rgb*extra)/max(.00001,a);c.a=a;}
  else if(t==100){vec4 blurred=vec4(sum/max(.00001,coverage),coverage/9.);c=flintDistMix(c,blurred,amount);}
  else if(t==103){float edge=(1.-smoothstep(.0,max(.001,p.z),c.a))*step(p.z,strongest.a);c.rgb=mix(c.rgb,strongest.rgb,edge*amount);}
  else if(t==104||t==107){
   float outside=max(0.,maxA-c.a)*amount;
   float flicker=t==104?mix(1.,.45+.55*flintNoise(baseUv*20.+vec2(flintFrame*p.z)),p.w):1.;
   outside*=flicker;
   float a=c.a+outside*(1.-c.a);
   vec3 rgb=(c.rgb*c.a+flintEffectColors[i]*outside*(1.-c.a))/max(.00001,a);
   if(t==104)rgb=mix(rgb,flintEffectColors[i],max(0.,c.a-minA)*amount*flicker*.65);
   c=vec4(rgb,a);
  }
 }
 }
}
`;
/** Separate pass: background is the current accumulation, not the foreground or a fabricated tint. */
export const LIGHT_WRAP_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform sampler2D tBackdrop;
uniform vec4 uParams;
void main(){
 vec4 c=texture2D(tInput,vUv);
 if(c.a<.00001||uParams.x<=0.){gl_FragColor=c;return;}
 float low=c.a,coverage=0.;vec3 light=vec3(0.);
 for(int j=0;j<8;j++){
  float angle=float(j)*.7853981634;vec2 uv=vUv+vec2(cos(angle),sin(angle))*uParams.y;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))){low=0.;continue;}
  vec4 f=texture2D(tInput,uv),b=texture2D(tBackdrop,uv);
  low=min(low,f.a);float w=(1.-f.a)*b.a;light+=b.rgb*w;coverage+=w;
 }
 float edge=smoothstep(0.,max(.05,uParams.z),max(0.,c.a-low));
 float amount=uParams.x*edge*clamp(coverage/4.,0.,1.);
 c.rgb=mix(c.rgb,light/max(.00001,coverage)*uParams.w,amount);
 gl_FragColor=c;
}
`;
