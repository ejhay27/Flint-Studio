import type {EffectDefinition,EffectInstance} from './effects';
const kinds=['video','image','text','shape','group','particle','adjustment'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const strength=(initial=.5)=>n('strength','Strength',initial,0,1);
const tint=(initial:string)=>({key:'keyColor',label:'Tint',initial,type:'color' as const});
export const OPTICAL_ANALOG_EFFECTS:EffectDefinition[]=[
 {id:'anamorphic-streak',name:'Anamorphic Streak',category:'Optical',description:'Stretches bright regions along a controllable lens axis.',shader:76,kinds,params:[strength(),n('length','Length',.12,.002,.25,.001),n('threshold','Highlight threshold',.55,0,.99),n('angle','Angle',0,-180,180,1),tint('#83bcff')]},
 {id:'film-halation',name:'Film Halation',category:'Optical',description:'Warm highlight scatter around bright edges within the source alpha.',shader:77,kinds,params:[strength(.65),n('radius','Radius',.018,.001,.08,.001),n('threshold','Highlight threshold',.55,0,.99),n('softness','Softness',.2,.01,.5),tint('#ff6543')]},
 {id:'optical-diffusion',name:'Optical Diffusion',category:'Optical',description:'Soft highlight diffusion and reduced local contrast, retaining source coverage.',shader:78,kinds,params:[strength(.45),n('radius','Radius',.014,.001,.08,.001),n('threshold','Highlight threshold',.35,0,.99),n('lift','Shadow lift',.035,0,.2)]},
 {id:'diffraction-cross',name:'Diffraction Cross',category:'Optical',description:'Samples bright regions along two crossed optical axes.',shader:79,kinds,params:[strength(.55),n('length','Length',.085,.002,.22,.001),n('threshold','Highlight threshold',.6,0,.99),n('angle','Angle',45,-180,180,1),tint('#f4e3ca')]},
 {id:'lens-dirt',name:'Lens Dirt',category:'Optical',description:'Procedural fixed lens specks illuminated by the nearby image brightness.',shader:80,kinds,params:[strength(.35),n('density','Density',14,3,40,1),n('size','Speck radius',.24,.05,.45),n('seed','Seed',1,0,100,1),tint('#cfc3ad')]},
 {id:'film-gate-weave',name:'Film Gate Weave',category:'Analog',description:'Frame-seeded film transport drift with optional rotational jitter.',shader:81,kinds,params:[strength(.65),n('offset','Offset',.007,0,.04,.001),n('speed','Frame changes per second',18,1,30,1),n('rotation','Rotation',.4,0,3,.1)]},
 {id:'vhs-tracking',name:'VHS Tracking',category:'Analog',description:'Moving horizontal tracking band with displaced rows and chroma bleed.',shader:82,kinds,params:[strength(.65),n('offset','Row displacement',.035,0,.12,.001),n('speed','Band speed',.4,-2,2,.05),n('width','Band width',.09,.015,.35,.005)]},
 {id:'crt-phosphor',name:'CRT Phosphor',category:'Analog',description:'Simulates RGB phosphor triads and horizontal raster rows.',shader:83,kinds,params:[strength(.7),n('density','Triads across frame',120,24,240,1),n('rows','Raster rows',100,24,240,1),n('darkness','Grid darkness',.6,0,1)]},
 {id:'film-scratches',name:'Film Scratches',category:'Analog',description:'Deterministic narrow vertical scratches that change over time.',shader:84,kinds,params:[strength(.5),n('density','Scratch density',25,4,80,1),n('width','Scratch width',.08,.01,.3),n('speed','Changes per second',8,1,24,1),tint('#e9ddc9')]},
 {id:'film-light-leak',name:'Film Light Leak',category:'Analog',description:'An animated warm exposure wash entering from an adjustable edge.',shader:85,kinds,params:[strength(.5),n('width','Spread',.35,.05,.85),n('angle','Angle',0,-180,180,1),n('speed','Drift speed',.35,0,2,.05),tint('#ff9452')]},
];
export function opticalAnalogVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const def=OPTICAL_ANALOG_EFFECTS.find(d=>d.id===effect.type);if(!def)return;
 const a=def.params.filter(p=>p.type!=='color').map(p=>{const raw=v[p.key],value=typeof raw==='number'&&Number.isFinite(raw)?raw:Number(p.initial);const bounded=Math.max(p.min??-1e6,Math.min(p.max??1e6,value));return p.key==='angle'||p.key==='rotation'?bounded*Math.PI/180:bounded});
 return [a[0]??0,a[1]??0,a[2]??0,a[3]??0];
}
/** Fixed tap counts, straight alpha inputs; no persistent frame history or simulated physical lens claims. */
export const OPTICAL_ANALOG_SHADER=`
else if(t>=76&&t<=85){
 float amount=clamp(p.x,0.,1.);
 if(amount>0.){
 vec3 tint=flintEffectColors[i],lum=vec3(.2126,.7152,.0722);
 if(t==76||t==79){
  vec2 dir=vec2(cos(p.w),sin(p.w));vec3 light=vec3(0.);
  for(int j=1;j<=5;j++){
   float k=float(j)/5.,weight=1.-k*.75;
   vec2 offset=dir*p.y*k;
   vec3 a=flintPremultSample(baseUv+offset).rgb,b=flintPremultSample(baseUv-offset).rgb;
   light+=(max(a-vec3(p.z),vec3(0.))+max(b-vec3(p.z),vec3(0.)))*weight;
   if(t==79){vec2 crossDir=vec2(-dir.y,dir.x)*p.y*k;vec3 l=flintPremultSample(baseUv+crossDir).rgb,r=flintPremultSample(baseUv-crossDir).rgb;light+=(max(l-vec3(p.z),vec3(0.))+max(r-vec3(p.z),vec3(0.)))*weight*.65;}
  }
  c.rgb+=tint*light*amount*.3;
 }else if(t==77||t==78){
  vec3 scatter=vec3(0.);float coverage=0.;
  for(int j=0;j<8;j++){
   float angle=float(j)*.7853981634;vec2 dir=vec2(cos(angle),sin(angle));vec4 s=flintPremultSample(baseUv+dir*p.y);
   float bright=smoothstep(p.z,min(1.,p.z+(t==77?p.w:.25)),dot(s.rgb,lum));scatter+=s.rgb*bright;coverage+=s.a;
  }
  scatter/=max(1.,coverage);
  if(t==77){float edge=max(0.,dot(scatter,lum)-dot(c.rgb,lum)*.35);c.rgb+=tint*edge*amount;}
  else c.rgb=mix(c.rgb,c.rgb*.85+scatter*.55+vec3(p.w),amount);
 }else if(t==80){
  vec2 q=baseUv*p.y,cell=floor(q);vec2 center=vec2(flintHash(cell+vec2(p.w,7.)),flintHash(cell+vec2(13.,p.w)))*.6+.2;
  float dust=(1.-smoothstep(p.z*.2,p.z,length(fract(q)-center)))*step(.62,flintHash(cell+vec2(41.,p.w)));
  vec3 light=flintPremultSample(baseUv+vec2(.025,0.)).rgb+flintPremultSample(baseUv-vec2(.025,0.)).rgb;
  c.rgb+=tint*dust*amount*dot(light*.5,lum);
 }else if(t==81){
  float f=floor(flintFrame*p.z),a=(flintHash(vec2(f,7.))-.5)*2.*p.w*amount;
  vec2 q=baseUv-.5;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
  q+=(vec2(flintHash(vec2(f,19.)),flintHash(vec2(f,37.)))-.5)*2.*p.y*amount;
  c=flintWarpSample(q+.5);
 }else if(t==82){
  float center=fract(flintFrame*p.z+.37),d=abs(baseUv.y-center);d=min(d,1.-d);
  float band=1.-smoothstep(p.w*.2,p.w,d),row=floor(baseUv.y*160.);
  float wobble=(flintHash(vec2(row,floor(flintFrame*12.)))-.5)*2.;
  vec2 q=baseUv+vec2(p.y*amount*band*wobble,0.);
  vec4 v=flintWarpSample(q);vec4 r=flintWarpSample(q+vec2(p.y*.18*amount,0.)),b=flintWarpSample(q-vec2(p.y*.18*amount,0.));
  v.rgb=mix(v.rgb,vec3(r.r,v.g,b.b),amount*.6);c=v;
 }else if(t==83){
  float channel=mod(floor(baseUv.x*p.y*3.),3.);
  vec3 phosphor=channel<1.?vec3(1.,.22,.22):channel<2.?vec3(.22,1.,.22):vec3(.22,.22,1.);
  float line=smoothstep(.05,.25,fract(baseUv.y*p.z))*(1.-smoothstep(.75,.95,fract(baseUv.y*p.z)));
  c.rgb*=mix(vec3(1.),phosphor*(1.-p.w*(1.-line)),amount);
 }else if(t==84){
  float frame=floor(flintFrame*p.w),col=floor(baseUv.x*p.y),u=fract(baseUv.x*p.y);
  float x=flintHash(vec2(col,frame)),start=flintHash(vec2(col+12.,frame)),span=.2+.65*flintHash(vec2(col+42.,frame));
  float mark=(1.-smoothstep(p.z*.3,p.z,abs(u-x)))*step(.88,flintHash(vec2(col+8.,frame)));
  mark*=smoothstep(start-.05,start,baseUv.y)*(1.-smoothstep(start+span,start+span+.05,baseUv.y));c.rgb=mix(c.rgb,tint,mark*amount);
 }else if(t==85){
  vec2 dir=vec2(cos(p.z),sin(p.z));float distance=dot(baseUv-.5,dir)+.5;
  float drift=.075*sin(flintFrame*p.w*6.283185);
  float leak=1.-smoothstep(0.,max(.001,p.y+drift),distance);
  c.rgb+=tint*leak*leak*amount;
 }
 }
}
`;
