import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.65)=>n('strength','Strength',initial,0,1);
const scale=(initial=20)=>n('scale','Scale',initial,2,100,.1);
const tint=(initial:string)=>({key:'keyColor',label:'Tint',initial,type:'color' as const});
export const STYLIZATION_EFFECTS:EffectDefinition[]=[
 {id:'watercolor-wash',name:'Watercolor Wash',category:'Stylization',description:'Combines local pigment averaging, tonal wash and procedural paper granulation.',shader:123,kinds,params:[strength(),n('radius','Pigment spread',.012,.001,.06,.001),scale(45),n('granulation','Granulation',.35,0,1)]},
 {id:'oil-impasto',name:'Oil Impasto',category:'Stylization',description:'Selects the lowest-variance neighborhood quadrant to create painterly color regions with texture relief.',shader:124,kinds,params:[strength(),n('radius','Stroke radius',.018,.002,.06,.001),scale(35),n('relief','Relief',.3,0,1)]},
 {id:'ink-bleed',name:'Ink Bleed',category:'Stylization',description:'Spreads dark pigment through a noisy neighborhood minimum while preserving the original alpha.',shader:125,kinds,params:[strength(),n('radius','Bleed radius',.009,.001,.05,.001),scale(35),n('irregularity','Irregularity',.45,0,1),tint('#19202b')]},
 {id:'comic-screentone',name:'Comic Screentone',category:'Stylization',description:'Adds luminance-controlled printed dots in shadow regions with local gradient inking.',shader:126,kinds,params:[strength(),scale(42),n('threshold','Shadow threshold',.65,.1,.95),n('ink','Edge ink',.6,0,1),tint('#172133')]},
 {id:'holographic-foil',name:'Holographic Foil',category:'Texture',description:'Creates animated iridescent bands driven by image luminance and an adjustable angle.',shader:127,kinds,params:[strength(),scale(8),n('angle','Angle',35,-180,180,1),n('speed','Evolution speed',.45,-3,3,.05)]},
 {id:'brushed-metal',name:'Brushed Metal',category:'Texture',description:'Directional fine-grain material with anisotropic highlights; preserves the source silhouette.',shader:128,kinds,params:[strength(),scale(60),n('angle','Brush angle',0,-180,180,1),n('contrast','Grain contrast',.4,0,1),tint('#b8c3cc')]},
 {id:'paper-fiber',name:'Paper Fiber',category:'Texture',description:'Overlays deterministic multiscale fibers and tonal paper variation.',shader:129,kinds,params:[strength(.5),scale(55),n('grain','Fiber contrast',.4,0,1),n('seed','Seed',1,0,100,1),tint('#ebdbc2')]},
 {id:'woven-canvas',name:'Woven Canvas',category:'Texture',description:'Creates crossing warp and weft threads with alternating simulated relief.',shader:130,kinds,params:[strength(.55),scale(65),n('angle','Weave angle',0,-180,180,1),n('relief','Thread relief',.45,0,1),tint('#d5bc99')]},
 {id:'ceramic-glaze',name:'Ceramic Glaze',category:'Texture',description:'Creates fine procedural crackle and glossy surface highlights inside visible pixels.',shader:131,kinds,params:[strength(.6),scale(18),n('width','Crackle width',.035,.005,.15,.005),n('gloss','Gloss',.45,0,1),tint('#b4d7df')]},
 {id:'wood-grain',name:'Wood Grain',category:'Texture',description:'Creates flowing annual-ring patterns with adjustable direction and grain irregularity.',shader:132,kinds,params:[strength(),scale(18),n('angle','Grain direction',10,-180,180,1),n('warp','Grain irregularity',.4,0,1),tint('#b98b56')]},
];
export const isStylizationShader=(id:number)=>Number.isInteger(id)&&id>=123&&id<=132;
export function stylizationVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=STYLIZATION_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],x=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial),bounded=Math.max(p.min!,Math.min(p.max!,x));return p.key==='angle'?bounded*Math.PI/180:bounded});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
export const STYLIZATION_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec4 uParams;
uniform vec3 uColor;
uniform float uAspect;
uniform float uTime;
uniform int uMode;
float hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise2(vec2 p){vec2 g=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(g),hash2(g+vec2(1.,0.)),f.x),mix(hash2(g+vec2(0.,1.)),hash2(g+vec2(1.)),f.x),f.y);}
float luma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
vec2 rotate2(vec2 p,float a){return mat2(cos(a),-sin(a),sin(a),cos(a))*p;}
vec4 sampleAt(vec2 uv){return texture2D(tInput,clamp(uv,vec2(0.),vec2(1.)));}
void main(){
 vec4 c=texture2D(tInput,vUv);float amount=clamp(uParams.x,0.,1.);
 if(amount<=0.||c.a<=.00001){gl_FragColor=c;return;}
 float aspect=max(.01,uAspect);vec2 q=vUv*vec2(aspect,1.),ratio=vec2(1./aspect,1.);
 float y=luma(c.rgb);vec3 result=c.rgb;
 if(uMode==123){
  vec3 total=c.rgb*c.a;float weight=c.a;
  for(int j=0;j<8;j++){float a=float(j)*.78539816;vec4 s=sampleAt(vUv+vec2(cos(a),sin(a))*uParams.y*ratio);total+=s.rgb*s.a;weight+=s.a;}
  vec3 pigment=total/max(.00001,weight);float grain=noise2(q*uParams.z*2.)-.5;
  result=mix(pigment,vec3(.96,.94,.88),.12)+grain*uParams.w*(1.-luma(pigment))*.45;
 }else if(uMode==124){
  float best=1e5;vec3 paint=c.rgb;
  for(int j=0;j<4;j++){
   vec2 signv=vec2(mod(float(j),2.)<.5?-1.:1.,j<2?-1.:1.);
   vec3 sum=c.rgb*c.a,sq=c.rgb*c.rgb*c.a;float weight=c.a;
   for(int k=1;k<=4;k++){vec2 off=vec2(mod(float(k),3.),floor(float(k)/3.)+1.)*.5;vec4 s=sampleAt(vUv+off*signv*uParams.y*ratio);sum+=s.rgb*s.a;sq+=s.rgb*s.rgb*s.a;weight+=s.a;}
   vec3 mean=sum/max(.00001,weight),var=max(vec3(0.),sq/max(.00001,weight)-mean*mean);float score=dot(var,vec3(1.));
   if(score<best){best=score;paint=mean;}
  }
  float relief=noise2(q*uParams.z*vec2(1.5,5.))-.5;result=paint*(1.+relief*uParams.w*.45);
 }else if(uMode==125){
  float darkest=y;float irregular=mix(1.,.4+noise2(q*uParams.z),uParams.w);
  for(int j=0;j<8;j++){float a=float(j)*.78539816;vec4 s=sampleAt(vUv+vec2(cos(a),sin(a))*uParams.y*irregular*ratio);darkest=min(darkest,mix(y,luma(s.rgb),s.a));}
  result=mix(c.rgb,uColor,clamp((y-darkest)*2.5,0.,1.));
 }else if(uMode==126){
  vec2 cell=fract(rotate2(q,.35)*uParams.y)-.5;float dotSize=sqrt(clamp(1.-y/max(.001,uParams.z),0.,1.))*.52;
  float dots=1.-smoothstep(dotSize-.02,dotSize+.02,length(cell));
  vec2 d=vec2(.003/aspect,.003);float edge=abs(luma(sampleAt(vUv+vec2(d.x,0.)).rgb)-luma(sampleAt(vUv-vec2(d.x,0.)).rgb))+abs(luma(sampleAt(vUv+vec2(0.,d.y)).rgb)-luma(sampleAt(vUv-vec2(0.,d.y)).rgb));
  result=mix(c.rgb,uColor,max(dots*.65,smoothstep(.07,.3,edge)*uParams.w));
 }else if(uMode==127){
  float band=rotate2(q,uParams.z).x*uParams.y+y*2.+uTime*uParams.w;
  vec3 rainbow=.5+.5*cos(band*6.283185+vec3(0.,2.094395,4.18879));result=mix(c.rgb,rainbow,.65)*(.65+.55*y);
 }else if(uMode==128){
  vec2 p=rotate2(q,uParams.z);float grain=noise2(p*vec2(uParams.y*.15,uParams.y*5.))-.5;
  float spec=pow(.5+.5*cos(p.y*9.+y*2.),6.);result=mix(c.rgb,uColor,.45)*(1.+grain*uParams.w)+spec*uParams.w*.22;
 }else if(uMode==129){
  vec2 p=q*uParams.y+vec2(uParams.w*3.1,uParams.w);float fiber=noise2(p*vec2(2.,7.))*.65+noise2(p*.45)*.35-.5;
  result=mix(c.rgb,c.rgb*uColor,.35)+fiber*uParams.z*.45;
 }else if(uMode==130){
  vec2 p=rotate2(q,uParams.z)*uParams.y;float a=sin(p.x*6.283185),b=sin(p.y*6.283185);float over=mod(floor(p.x)+floor(p.y),2.);
  float weave=mix(a,b,over)*uParams.w*.22;result=mix(c.rgb,c.rgb*uColor,.4)*(1.+weave);
 }else if(uMode==131){
  vec2 p=q*uParams.y,g=floor(p);float nearest=10.,second=10.;
  for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vec2 cell=g+vec2(float(j),float(k));vec2 site=cell+vec2(hash2(cell+vec2(2.,7.)),hash2(cell+vec2(9.,3.)));float d=length(p-site);if(d<nearest){second=nearest;nearest=d;}else second=min(second,d);}
  float crack=1.-smoothstep(uParams.z*.3,uParams.z,second-nearest);
  float shine=pow(max(0.,1.-nearest),4.)*uParams.w;result=mix(c.rgb,uColor,.35)*(1.-crack*.4)+shine*.25;
 }else if(uMode==132){
  vec2 p=rotate2(q,uParams.z);float bend=noise2(p*vec2(3.,8.))*uParams.w*4.;float ring=.5+.5*sin((p.y*uParams.y+bend)*6.283185);
  result=mix(c.rgb,uColor,.48)*(.72+ring*.42);
 }
 gl_FragColor=vec4(clamp(mix(c.rgb,result,amount),0.,1.),c.a);
}
`;
