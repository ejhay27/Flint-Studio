import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.65)=>n('strength','Strength',initial,0,1);
const tint=(initial:string)=>({key:'keyColor',label:'Target hue',initial,type:'color' as const});
const radius=(initial=.006)=>n('radius','Radius (frame height)',initial,.001,.06,.001);
export const FINISHING_EFFECTS:EffectDefinition[]=[
 {id:'highlight-rolloff',name:'Highlight Rolloff',category:'Color',description:'Compresses bright tones above an adjustable knee with a continuous luminance curve; does not recover clipped source detail.',shader:143,kinds,params:[strength(),n('knee','Knee',.65,.1,.95),n('compression','Compression',2,.1,8,.1)]},
 {id:'shadow-lift',name:'Shadow Lift',category:'Color',description:'Lifts existing dark detail with a smoothly fading tonal mask and optional chroma protection.',shader:144,kinds,params:[strength(),n('threshold','Shadow range',.35,.05,.8),n('lift','Lift',.15,0,.5),n('protect','Chroma protection',.8,0,1)]},
 {id:'gamut-soft-clip',name:'Gamut Soft Clip',category:'Color',description:'Softly compresses highly saturated colors toward the neutral axis within the working RGB gamut; not ICC or HDR gamut conversion.',shader:145,kinds,params:[strength(),n('knee','Chroma knee',.65,.05,.95),n('compression','Compression',2,.1,8,.1)]},
 {id:'hue-selective-saturation',name:'Hue Selective Saturation',category:'Color',description:'Adjusts saturation only near a selected hue using a circular hue-distance mask.',shader:146,kinds,params:[strength(),n('saturation','Saturation change',.4,-1,1),n('width','Hue width (degrees)',35,5,180,1),n('feather','Hue feather (degrees)',25,1,90,1),tint('#e69550')]},
 {id:'hue-selective-shift',name:'Hue Selective Shift',category:'Color',description:'Rotates a selected hue range while retaining HSV value and saturation.',shader:147,kinds,params:[strength(),n('angle','Hue rotation',30,-180,180,1),n('width','Hue width (degrees)',40,5,180,1),n('feather','Hue feather (degrees)',20,1,90,1),tint('#e69550')]},
 {id:'film-density',name:'Film Density',category:'Color',description:'Applies an artistic optical-density curve with adjustable black floor and highlight shoulder.',shader:148,kinds,params:[strength(),n('density','Density',1.3,.2,3,.05),n('floor','Black floor',.025,0,.2,.005),n('shoulder','Highlight shoulder',.12,0,.5,.005)]},
 {id:'unsharp-mask',name:'Unsharp Mask',category:'Utility',description:'Sharpens by subtracting an alpha-weighted neighborhood blur, with a noise threshold.',shader:149,kinds,params:[strength(),radius(),n('gain','Detail gain',1.4,0,3,.05),n('threshold','Noise threshold',.025,0,.2,.005)]},
 {id:'local-contrast',name:'Local Contrast',category:'Color',description:'Enhances broad luminance differences using an alpha-weighted neighborhood and luminance-preserving RGB adjustment.',shader:150,kinds,params:[strength(),radius(.035),n('gain','Contrast gain',.8,0,2,.05),n('limit','Maximum adjustment',.15,.01,.5,.01)]},
];
export const isFinishingShader=(id:number)=>Number.isInteger(id)&&id>=143&&id<=150;
export function finishingVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=FINISHING_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],x=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial),value=Math.max(p.min!,Math.min(p.max!,x));return p.key==='angle'||p.key==='width'||p.key==='feather'?value/360:value});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
export function highlightCurve(value:number,knee:number,compression:number){
 const y=Math.max(0,value),k=Math.max(.1,Math.min(.95,knee)),c=Math.max(.1,Math.min(8,compression));
 return y<=k?y:k+(y-k)/(1+c*(y-k));
}
export function hueDistance(a:number,b:number){const d=((a-b)%1+1)%1;return Math.min(d,1-d)}
export const FINISHING_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec4 uParams;
uniform vec3 uColor;
uniform float uAspect;
uniform int uMode;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 rgb2hsv(vec3 c){
 float hi=max(max(c.r,c.g),c.b),lo=min(min(c.r,c.g),c.b),d=hi-lo,h=0.;
 if(d>.00001){if(hi==c.r)h=(c.g-c.b)/d;else if(hi==c.g)h=2.+(c.b-c.r)/d;else h=4.+(c.r-c.g)/d;h=fract(h/6.);}
 return vec3(h,hi>.00001?d/hi:0.,hi);
}
vec3 hsv2rgb(vec3 c){
 vec3 p=abs(fract(c.xxx+vec3(0.,2./3.,1./3.))*6.-3.);
 return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);
}
vec3 localMean(vec4 c,float radius){
 vec3 total=c.rgb*c.a;float weight=c.a;
 for(int j=0;j<12;j++){
  float a=float(j)*2.39996323,r=sqrt((float(j)+.5)/12.)*radius;
  vec2 uv=vUv+vec2(cos(a)/max(.01,uAspect),sin(a))*r;
  vec4 s=texture2D(tInput,clamp(uv,vec2(0.),vec2(1.)));
  total+=s.rgb*s.a;weight+=s.a;
 }
 return total/max(.00001,weight);
}
void main(){
 vec4 c=texture2D(tInput,vUv);float amount=clamp(uParams.x,0.,1.);
 if(amount<=0.||c.a<=.00001){gl_FragColor=c;return;}
 float y=luma(c.rgb);vec3 result=c.rgb;
 if(uMode==143){
  float d=max(0.,y-uParams.y);float outY=y-d+d/(1.+uParams.z*d);
  result=c.rgb*(outY/max(.00001,y));
 }else if(uMode==144){
  float lift=uParams.z*(1.-smoothstep(0.,uParams.y,y))*(1.-y);
  vec3 neutral=c.rgb+vec3(lift);vec3 preserved=y>.00001?c.rgb*(y+lift)/y:vec3(lift);
  result=mix(neutral,preserved,uParams.w);
 }else if(uMode==145){
  vec3 chroma=c.rgb-vec3(y);float boundary=1.;
  for(int j=0;j<3;j++){
   float v=chroma[j];if(v>.00001)boundary=min(boundary,(1.-y)/v);else if(v<-.00001)boundary=min(boundary,-y/v);
  }
  float normalized=clamp(1./max(.00001,boundary),0.,1.);
  // Input is normally already in gamut; measure distance to RGB cube boundary directly.
  normalized=max(max(chroma.r>0.?chroma.r/max(.00001,1.-y):-chroma.r/max(.00001,y),chroma.g>0.?chroma.g/max(.00001,1.-y):-chroma.g/max(.00001,y)),chroma.b>0.?chroma.b/max(.00001,1.-y):-chroma.b/max(.00001,y));
  float d=max(0.,normalized-uParams.y),compressed=normalized-d+d/(1.+uParams.z*d);
  result=vec3(y)+chroma*(normalized>.00001?compressed/normalized:1.);
 }else if(uMode==146||uMode==147){
  vec3 hsv=rgb2hsv(c.rgb),target=rgb2hsv(uColor);float d=abs(hsv.x-target.x);d=min(d,1.-d);
  float mask=(1.-smoothstep(uParams.z,uParams.z+uParams.w,d))*smoothstep(.01,.08,hsv.y)*step(.01,target.y);
  if(uMode==146){float change=uParams.y;hsv.y=clamp(hsv.y+mask*change*(change>0.?1.-hsv.y:hsv.y),0.,1.);}
  else hsv.x=fract(hsv.x+uParams.y*mask);
  result=hsv2rgb(hsv);
 }else if(uMode==148){
  vec3 trans=pow(clamp(c.rgb,0.,1.),vec3(uParams.y));trans=trans/(1.+uParams.w*trans);
  result=vec3(uParams.z)+(1.-uParams.z)*trans*(1.+uParams.w);
 }else if(uMode==149){
  vec3 detail=c.rgb-localMean(c,uParams.y);float magnitude=length(detail);
  result=c.rgb+detail*uParams.z*smoothstep(uParams.w,uParams.w+.02,magnitude);
 }else if(uMode==150){
  float d=clamp((y-luma(localMean(c,uParams.y)))*uParams.z,-uParams.w,uParams.w);
  result=y>.00001?c.rgb*max(0.,y+d)/y:vec3(max(0.,d));
 }
 gl_FragColor=vec4(clamp(mix(c.rgb,result,amount),0.,1.),c.a);
}
`;
