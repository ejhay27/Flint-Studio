import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment','comp'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.7)=>n('strength','Strength',initial,0,1);
const speed=(initial=1)=>n('speed','Evolution speed',initial,-4,4,.05);
const seed=()=>n('seed','Seed',1,0,100,1);
const scale=(initial=10)=>n('scale','Scale',initial,2,80,.1);
const tint=(initial:string)=>({key:'keyColor',label:'Color',initial,type:'color' as const});
export const ENERGY_EFFECTS:EffectDefinition[]=[
 {id:'lightning-arc',name:'Lightning Arc',category:'Procedural',description:'Generates a seeded branching lightning stroke with a luminous core and animated flicker.',shader:133,kinds,params:[strength(),n('width','Core width',.007,.001,.025,.001),speed(2),seed(),tint('#8acbff')]},
 {id:'plasma-field',name:'Plasma Field',category:'Procedural',description:'Animates intersecting coherent wave filaments with soft colored energy emission.',shader:134,kinds,params:[strength(),scale(9),speed(.8),seed(),tint('#b382ff')]},
 {id:'aurora-curtain',name:'Aurora Curtain',category:'Procedural',description:'Creates layered flowing curtains of light with a soft vertical fade.',shader:135,kinds,params:[strength(),scale(7),speed(.4),seed(),tint('#65edbf')]},
 {id:'flame-plume',name:'Flame Plume',category:'Procedural',description:'Generates an upward evolving tapered flame field using seeded turbulent noise; not a fluid simulation.',shader:136,kinds,params:[strength(),n('width','Plume width',.28,.05,.8),speed(1.5),seed(),tint('#ff762e')]},
 {id:'electric-web',name:'Electric Web',category:'Procedural',description:'Animates luminous cellular boundaries with traveling pulses.',shader:137,kinds,params:[strength(),scale(12),speed(1.3),seed(),tint('#62ceff')]},
 {id:'spark-fountain',name:'Spark Fountain',category:'Particles',description:'Evaluates seeded ballistic point trajectories in screen space, with fading lifetimes and no persistent particle state.',shader:138,kinds,params:[strength(),n('spread','Spread',.45,.05,1),speed(1),seed(),tint('#ffd28c')]},
 {id:'shockwave-ring',name:'Shockwave Ring',category:'Procedural',description:'Generates a repeating expanding ring with a soft luminous wavefront.',shader:139,kinds,params:[strength(),n('width','Wave width',.025,.003,.12,.001),speed(.6),seed(),tint('#a8e8ff')]},
 {id:'energy-vortex',name:'Energy Vortex',category:'Procedural',description:'Rotates spiral energy bands around a composition-centered core.',shader:140,kinds,params:[strength(),n('arms','Spiral arms',4,2,12,1),speed(1),seed(),tint('#ba99ff')]},
 {id:'meteor-streaks',name:'Meteor Streaks',category:'Particles',description:'Generates seeded falling diagonal light streaks with tapered tails and repeating lifetimes.',shader:141,kinds,params:[strength(),scale(10),speed(1),seed(),tint('#c9e4ff')]},
 {id:'particle-dissolve',name:'Particle Dissolve',category:'Particles',description:'Keyframe progress to shrink source-color cells into fading dots. Image-space breakup rather than simulated particles.',shader:142,kinds,params:[n('strength','Dissolve progress',.45,0,1),scale(30),n('softness','Particle softness',.08,.005,.25,.005),seed()]},
];
export const isEnergyShader=(id:number)=>Number.isInteger(id)&&id>=133&&id<=142;
export function energyVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const d=ENERGY_EFFECTS.find(e=>e.id===effect.type);if(!d)return;
 const a=d.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],x=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial);return Math.max(p.min!,Math.min(p.max!,x))});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
export const ENERGY_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec4 uParams;
uniform vec3 uColor;
uniform float uAspect;
uniform float uTime;
uniform int uMode;
float hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise2(vec2 p){vec2 g=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(g),hash2(g+vec2(1.,0.)),f.x),mix(hash2(g+vec2(0.,1.)),hash2(g+vec2(1.)),f.x),f.y);}
float fbm(vec2 p){float f=0.,w=.5;for(int j=0;j<4;j++){f+=noise2(p)*w;p=p*2.03+vec2(5.2,9.7);w*=.5;}return f/.9375;}
float glowLine(float d,float width){return .68*exp(-abs(d)/max(.0001,width))+.32*exp(-abs(d)/max(.0001,width*4.));}
void main(){
 vec4 c=texture2D(tInput,vUv);float amount=clamp(uParams.x,0.,1.);
 if(amount<=0.){gl_FragColor=c;return;}
 float aspect=max(.01,uAspect),seed=uParams.w;
 float time=uTime*uParams.z;vec2 q=(vUv-.5)*vec2(aspect,1.);float light=0.,core=0.;
 if(uMode==133){
  float y=vUv.y,t=floor(time*12.);float bend=(fbm(vec2(y*8.+seed,t*.3))-.5)*.5;
  float d=q.x-bend;light=glowLine(d,uParams.y);
  for(int j=0;j<2;j++){float f=float(j);float origin=.3+f*.35;float v=y-origin;float branch=bend+v*(f<.5?.72:-.72)+(noise2(vec2(y*28.+seed,f+t*.11))-.5)*.08;light=max(light,glowLine(q.x-branch,uParams.y*.5)*smoothstep(0.,.05,v)*(1.-smoothstep(.16,.42,v))*.7);}
  light*=.6+.4*hash2(vec2(t,seed));core=exp(-abs(d)/max(.0001,uParams.y*.35));
 }else if(uMode==134){
  vec2 p=q*uParams.y;float a=sin(p.x+sin(p.y+time)+seed),b=sin(p.y*1.4+sin(p.x*.7-time)+seed);
  float field=abs(a+b+noise2(p*.5+time*.12)-.5);light=exp(-field*4.);core=exp(-field*12.);
 }else if(uMode==135){
  for(int j=0;j<3;j++){float k=float(j);float x=q.x*uParams.y;float center=.12+k*.12+sin(x*.6+time+k+seed)*.08+(noise2(vec2(x*.7,seed+k+time*.15))-.5)*.18;
   float fade=exp(-abs(vUv.y-center)/(.1+k*.035));float folds=.3+.7*pow(.5+.5*sin(x*3.+time+k),2.);light+=fade*folds*.36;}
 }else if(uMode==136){
  float y=vUv.y;float taper=max(.025,uParams.y*(1.-y*.82));float p=fbm(vec2(q.x*12.+seed,y*7.-time*2.));
  float edge=1.-smoothstep(taper*.35,taper,abs(q.x+(p-.5)*.15));float rise=1.-smoothstep(.45,.99,y);
  light=edge*rise*smoothstep(.2,.65,p+y*.12);core=light*edge*(1.-y)*.8;
 }else if(uMode==137){
  vec2 p=q*uParams.y,g=floor(p);float first=10.,second=10.;
  for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vec2 cell=g+vec2(float(j),float(k));vec2 site=cell+.5+.35*sin(vec2(hash2(cell+seed),hash2(cell+seed+vec2(9.,17.)))*6.283185+time);float d=length(p-site);if(d<first){second=first;first=d;}else second=min(second,d);}
  float edge=second-first;light=exp(-edge*18.)*(.35+.65*pow(.5+.5*sin((p.x+p.y)*.7-time*3.),3.));core=exp(-edge*55.)*.4;
 }else if(uMode==138){
  for(int j=0;j<20;j++){float id=float(j)+seed*31.;float age=fract(time*.7+hash2(vec2(id,2.)));float vx=(hash2(vec2(id,3.))-.5)*uParams.y*2.;float vy=.65+.45*hash2(vec2(id,5.));vec2 p=vec2(vx*age,-.43+vy*age-.55*age*age);
   float d=length((q-p)*vec2(1.,.8));float fade=(1.-age)*smoothstep(0.,.06,age);light+=exp(-d*85.)*fade;core+=exp(-d*220.)*fade;}
 }else if(uMode==139){
  float r=length(q);float phase=fract(time+seed*.013);float front=phase*(.6+.5*aspect);
  light=glowLine(r-front,uParams.y)*(1.-phase);core=exp(-abs(r-front)/max(.0001,uParams.y*.3))*(1.-phase);
 }else if(uMode==140){
  float r=length(q),a=atan(q.y,q.x+1e-6);float arm=.5+.5*sin(a*floor(uParams.y+.5)+r*27.-time*4.+seed);
  float fade=exp(-r*3.)*smoothstep(.01,.07,r);light=pow(arm,6.)*fade;core=pow(arm,16.)*fade*.6;
 }else if(uMode==141){
  vec2 p=mat2(.7071,-.7071,.7071,.7071)*q*uParams.y;float column=floor(p.x),rnd=hash2(vec2(column,seed));float f=fract(p.y+time*(.5+rnd)+rnd*13.);
  float x=abs(fract(p.x)-.25-.5*rnd);float streak=exp(-x*70.)*smoothstep(.0,.08,f)*(1.-smoothstep(.08,.55,f));
  light=streak*(.3+.7*rnd);core=exp(-x*150.)*exp(-abs(f-.08)*50.);
 }else if(uMode==142){
  vec2 grid=vec2(uParams.y*aspect,uParams.y),cell=floor(vUv*grid);vec2 local=fract(vUv*grid)-.5;
  float rnd=hash2(cell+seed),life=clamp((1.-amount)*1.5-rnd*.5,0.,1.);
  float radius=.71*life;float dotMask=1.-smoothstep(max(0.,radius-uParams.z),radius+uParams.z,length(local));
  float fade=1.-smoothstep(.85,1.,amount);vec4 pigment=texture2D(tInput,clamp((cell+.5)/grid,vec2(0.),vec2(1.)));
  float coverage=dotMask*life*fade;float blend=smoothstep(0.,.25,amount);float a=mix(c.a,pigment.a*coverage,blend);
  vec3 rgb=mix(c.rgb*c.a,pigment.rgb*pigment.a*coverage,blend);gl_FragColor=vec4(a>1e-5?rgb/a:vec3(0.),a);return;
 }
 float alpha=clamp(light*amount,0.,1.);vec3 color=mix(uColor,vec3(1.),clamp(core,0.,1.)*.75);
 float a=alpha+c.a*(1.-alpha);vec3 rgb=color*alpha+c.rgb*c.a*(1.-alpha);
 gl_FragColor=vec4(a>1e-5?rgb/a:vec3(0.),a);
}
`;
