import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.7)=>n('strength','Strength',initial,0,1);
const radius=(initial=.025)=>n('radius','Radius (frame height)',initial,0,.15,.001);
const center=(axis:string)=>n('center'+axis,'Center '+axis,.5,0,1);
const angle=(initial=0)=>n('angle','Angle',initial,-180,180,1);
export const ADVANCED_BLUR_EFFECTS:EffectDefinition[]=[
 {id:'directional-blur',name:'Directional Blur',category:'Blur',description:'Symmetric weighted image-space blur along a controllable direction.',shader:115,kinds,params:[strength(),radius(.045),angle(35),n('bias','Directional bias',0,-1,1)]},
 {id:'radial-spin-blur',name:'Radial Spin Blur',category:'Blur',description:'Integrates samples along arcs around an adjustable center.',shader:116,kinds,params:[strength(),n('angle','Arc angle',18,0,90,1),center('X'),center('Y')]},
 {id:'radial-zoom-blur',name:'Radial Zoom Blur',category:'Blur',description:'Blends samples along rays toward a chosen vanishing point.',shader:117,kinds,params:[strength(),n('radius','Zoom spread',.12,0,.5,.005),center('X'),center('Y')]},
 {id:'lens-bokeh-blur',name:'Lens Bokeh Blur',category:'Blur',description:'Approximates an image-space polygonal aperture with adjustable blade count and anamorphic ratio; not depth of field.',shader:118,kinds,params:[strength(),radius(.035),n('blades','Aperture blades',6,3,12,1),n('anamorphic','Anamorphic ratio',1,.5,2,.05)]},
 {id:'tilt-shift-blur',name:'Tilt Shift Blur',category:'Blur',description:'Maintains a centered sharp strip while increasing blur outside it.',shader:119,kinds,params:[strength(),radius(.045),n('width','Sharp strip width',.24,.02,.85,.01),angle()]},
 {id:'selective-focus-blur',name:'Selective Focus Blur',category:'Blur',description:'Keeps an adjustable central focus region sharp and blurs toward the edges.',shader:120,kinds,params:[strength(),radius(.035),n('width','Focus radius',.23,.03,1,.01),n('softness','Transition width',.25,.02,.8,.01)]},
 {id:'bilateral-soften',name:'Bilateral Soften',category:'Blur',description:'Softens nearby colors while reducing sampling across high-contrast edges.',shader:121,kinds,params:[strength(),radius(.012),n('threshold','Color tolerance',.15,.01,1,.01),n('alphaTolerance','Alpha tolerance',.2,.01,1,.01)]},
 {id:'highlight-bloom',name:'Highlight Bloom',category:'Optical',description:'Blurs only bright source energy and adds a controlled halo, including outside transparent silhouettes.',shader:122,kinds,params:[strength(),radius(.04),n('threshold','Highlight threshold',.6,0,.99),n('gain','Bloom gain',1.2,0,3,.05)]},
];
export const isAdvancedBlurShader=(id:number)=>Number.isInteger(id)&&id>=115&&id<=122;
export function advancedBlurVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=ADVANCED_BLUR_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.map(p=>{const raw=v[p.key],x=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial),bounded=Math.max(p.min!,Math.min(p.max!,x));return p.key==='angle'?bounded*Math.PI/180:bounded});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
export function blurTapCount(offscreen:boolean,scale:number){return offscreen?24:scale<.5?8:scale<.9?12:24}
export const ADVANCED_BLUR_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec4 uParams;
uniform float uAspect;
uniform int uMode;
uniform int uTaps;
vec4 premult(vec4 s){return vec4(s.rgb*s.a,s.a);}
vec4 straight(vec4 s){return vec4(s.a>1e-5?s.rgb/s.a:vec3(0.),s.a);}
vec4 sampleAt(vec2 uv){
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
 return texture2D(tInput,uv);
}
void main(){
 vec4 center=texture2D(tInput,vUv);
 float amount=clamp(uParams.x,0.,1.);
 if(amount<=0.||uParams.y<=0.){gl_FragColor=center;return;}
 float aspect=max(.01,uAspect);
 vec2 ratio=vec2(1./aspect,1.);
 float radius=uParams.y;
 if(uMode==119){vec2 p=(vUv-.5)*vec2(aspect,1.);vec2 normal=vec2(-sin(uParams.w),cos(uParams.w));radius*=smoothstep(uParams.z*.5,uParams.z*.5+.3,abs(dot(p,normal)));}
 if(uMode==120){float d=length((vUv-.5)*vec2(aspect,1.));radius*=smoothstep(uParams.z,uParams.z+uParams.w,d);}
 if(radius<.000001){gl_FragColor=center;return;}
 vec4 total=premult(center);float weight=1.;
 vec3 halo=vec3(0.);float haloAlpha=0.;
 for(int j=0;j<24;j++){
  if(j>=uTaps)break;
  float k=(float(j)+.5)/float(uTaps),w=1.;
  vec2 uv=vUv;
  if(uMode==115){float a=(k*2.-1.+uParams.w)*radius;uv+=vec2(cos(uParams.z),sin(uParams.z))*a*ratio;w=1.-abs(k*2.-1.)*.7;}
  else if(uMode==116){vec2 p=(vUv-vec2(uParams.z,uParams.w))*vec2(aspect,1.);float a=(k-.5)*radius;uv=vec2(uParams.z,uParams.w)+mat2(cos(a),-sin(a),sin(a),cos(a))*p*ratio;}
  else if(uMode==117){vec2 origin=vec2(uParams.z,uParams.w);uv=mix(vUv,origin,k*radius);}
  else{
   float a=float(j)*2.39996323,r=sqrt(k)*radius;vec2 dir=vec2(cos(a),sin(a));
   if(uMode==118){float blades=max(3.,floor(uParams.z+.5)),sector=6.2831853/blades;r*=cos(3.14159265/blades)/max(.1,cos(mod(a+sector*.5,sector)-sector*.5));dir.x*=uParams.w;}
   uv+=dir*r*ratio;
  }
  vec4 s=sampleAt(uv);
  if(uMode==121){float diff=length(s.rgb-center.rgb);float da=abs(s.a-center.a);w=exp(-diff*diff/max(.0001,uParams.z*uParams.z)-da*da/max(.0001,uParams.w*uParams.w));}
  if(uMode==122){float bright=smoothstep(uParams.z,min(1.,uParams.z+.15),dot(s.rgb,vec3(.2126,.7152,.0722)));halo+=s.rgb*s.a*bright;haloAlpha+=s.a*bright;}
  else{total+=premult(s)*w;weight+=w;}
 }
 if(uMode==122){
  float gain=amount*uParams.w/float(uTaps);float a=center.a+clamp(haloAlpha*gain,0.,1.)*(1.-center.a);
  vec3 energy=center.rgb*center.a+halo*gain;
  gl_FragColor=vec4(a>1e-5?energy/a:vec3(0.),a);
 }else gl_FragColor=straight(mix(premult(center),total/max(1.,weight),amount));
}
`;
