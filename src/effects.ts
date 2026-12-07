import {canonicalFxKeys,fxEase,type FxKey} from './effectCurves';
import {FINISHING_EFFECTS,finishingVector} from './finishingEffects';
import {ENERGY_EFFECTS,energyVector} from './energyEffects';
import {STYLIZATION_EFFECTS,stylizationVector} from './stylizationEffects';
import {ADVANCED_BLUR_EFFECTS,advancedBlurVector} from './advancedBlurEffects';
import {SPATIAL_EFFECTS,spatialVector} from './spatialEffects';
import {COMPOSITING_EFFECTS,compositingVector,COMPOSITING_HELPERS,COMPOSITING_SHADER} from './compositingEffects';
import {DISTORTION_EFFECTS,distortionVector,DISTORTION_HELPERS,DISTORTION_SHADER} from './distortionEffects';
import {TEMPORAL_EFFECTS,temporalVector} from './temporalEffects';
import {OPTICAL_ANALOG_EFFECTS,opticalAnalogVector,OPTICAL_ANALOG_SHADER} from './opticalAnalogEffects';
import {PROCEDURAL_EFFECTS,proceduralVector,PROCEDURAL_HELPERS,PROCEDURAL_SHADER} from './proceduralEffects';
import {LIBRARY_EFFECTS,libraryEffectVector,LIBRARY_EFFECT_SHADER} from './effectLibrary';
import {LIBRARY_TRANSITION_SHADER} from './transitionLibrary';
export type EffectParam={key:string;label:string;min?:number;max?:number;step?:number;initial:number|string;type?:'number'|'color'};
export type EffectDefinition={id:string;name:string;category:string;description:string;params:EffectParam[];kinds:string[];shader:number};
const any=['video','image','text','shape','group','particle','adjustment'];const p=(key:string,label:string,initial:number,min=0,max=1,step=.01):EffectParam=>({key,label,initial,min,max,step});const color=(key:string,label:string,initial:string):EffectParam=>({key,label,initial,type:'color'});
export const EFFECTS:EffectDefinition[]=[
{id:'gaussian-blur',name:'Gaussian Blur',category:'Blur',description:'Soft multi-tap blur',params:[p('radius','Radius',.012,0,.08,.001)],kinds:any,shader:1},
{id:'box-blur',name:'Box Blur',category:'Blur',description:'Uniform box sampling blur',params:[p('radius','Radius',.01,0,.08,.001)],kinds:any,shader:2},
{id:'glow',name:'Glow',category:'Lighting',description:'Bright-region bloom',params:[p('strength','Strength',.8,0,3,.05),p('radius','Radius',.012,0,.06,.001)],kinds:any,shader:3},
{id:'rgb-split',name:'RGB Split',category:'Stylization',description:'Offset color channels',params:[p('offset','Offset',.008,0,.05,.001),p('angle','Angle',0,-180,180,1)],kinds:any,shader:4},
{id:'wave-warp',name:'Wave Warp',category:'Distortion',description:'Animated sinusoidal displacement',params:[p('amplitude','Amplitude',.012,0,.08,.001),p('frequency','Frequency',18,1,80,1),p('speed','Speed',1,0,8,.1)],kinds:any,shader:5},
{id:'ripple',name:'Ripple',category:'Distortion',description:'Radial wave displacement',params:[p('amplitude','Amplitude',.012,0,.08,.001),p('frequency','Frequency',28,1,100,1),p('speed','Speed',1,0,8,.1)],kinds:any,shader:6},
{id:'pixelate',name:'Pixelate',category:'Stylization',description:'Pixel-grid sampling',params:[p('size','Cell size',36,2,180,1)],kinds:any,shader:7},
{id:'mirror',name:'Mirror',category:'Distortion',description:'Reflect texture across the center axis',params:[p('axis','Axis',0,0,1,1)],kinds:any,shader:8},
{id:'chroma-key',name:'Chroma Key',category:'Keying',description:'Remove a selected color with a tolerance matte',params:[color('keyColor','Key color','#00ff00'),p('tolerance','Tolerance',.28,0,1,.01),p('softness','Edge softness',.12,0,.5,.01),p('spill','Spill suppression',.6,0,1,.01)],kinds:['video','image'],shader:9},
{id:'film-grain',name:'Film Grain',category:'Texture',description:'Deterministic frame-seeded grain',params:[p('amount','Amount',.12,0,.6,.01),p('seed','Seed',1,0,10000,1)],kinds:any,shader:10},
{id:'scanlines',name:'Scanlines',category:'Stylization',description:'Fine horizontal display lines',params:[p('strength','Strength',.25,0,1,.01),p('frequency','Frequency',420,20,1000,1)],kinds:any,shader:11},
{id:'posterize',name:'Posterize',category:'Color',description:'Reduce tonal steps',params:[p('levels','Levels',6,2,32,1)],kinds:any,shader:12},
{id:'sepia',name:'Sepia',category:'Color',description:'Warm sepia color transform',params:[p('strength','Strength',1,0,1,.01)],kinds:any,shader:13},
{id:'negative',name:'Negative',category:'Color',description:'Invert RGB channels',params:[p('strength','Strength',1,0,1,.01)],kinds:any,shader:14},
{id:'brightness-contrast',name:'Brightness / Contrast',category:'Color',description:'Adjust luminance and contrast',params:[p('brightness','Brightness',0,-1,1,.01),p('contrast','Contrast',1,0,3,.01)],kinds:any,shader:15},
{id:'hue-shift',name:'Hue Shift',category:'Color',description:'Rotate hue in RGB color space',params:[p('amount','Amount',.1,-1,1,.01)],kinds:any,shader:16},
{id:'turbulence',name:'Turbulence',category:'Distortion',description:'Layered low-amplitude displacement',params:[p('amount','Amount',.01,0,.06,.001),p('frequency','Frequency',22,1,100,1),p('speed','Speed',1,0,8,.1)],kinds:any,shader:17},
...LIBRARY_EFFECTS,
...PROCEDURAL_EFFECTS,
...OPTICAL_ANALOG_EFFECTS,
...TEMPORAL_EFFECTS,
...DISTORTION_EFFECTS,
...COMPOSITING_EFFECTS,
...SPATIAL_EFFECTS,
...ADVANCED_BLUR_EFFECTS,
...STYLIZATION_EFFECTS,
...ENERGY_EFFECTS,
...FINISHING_EFFECTS,
];
export const EFFECT_CATEGORIES=['Blur','Color','Distortion','Motion','Lighting','Optical','Analog','Temporal','Stylization','Texture','Procedural','Perspective','3D','Particles','Keying','Compositing','Utility'];
export type EffectInstance={uid:string;type:string;enabled:boolean;params:Record<string,number|string>;keys:FxKey[]};
export function createEffect(type:string):EffectInstance{const def=EFFECTS.find(e=>e.id===type)!;return{uid:Math.random().toString(36).slice(2,10),type,enabled:true,params:Object.fromEntries(def.params.map(a=>[a.key,a.initial])),keys:[]}}
export function hexColor(value:unknown):[number,number,number]{const s=String(value||'#00ff00').replace('#','');const n=parseInt(s.length===3?s.split('').map(x=>x+x).join(''):s,16)||0;return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}
export function compileEffectStack(){return `uniform sampler2D flintLut; uniform float flintLutSize; uniform vec3 flintLutMin; uniform vec3 flintLutMax; uniform int flintEffectCount; uniform int flintEffectTypes[16]; uniform vec4 flintEffectParams[16]; uniform vec3 flintEffectColors[16]; uniform float flintFrame; uniform vec4 flintTransition; uniform vec3 flintTransitionColor; vec4 flintPremultSample(vec2 uv){vec4 c=texture2D(map,uv);return vec4(c.rgb*c.a,c.a);} ${PROCEDURAL_HELPERS} ${DISTORTION_HELPERS} ${COMPOSITING_HELPERS} vec4 flintApply(vec4 baseColor, vec2 baseUv){vec4 c=baseColor;for(int i=0;i<16;i++){if(i>=flintEffectCount)break;vec4 p=flintEffectParams[i];int t=flintEffectTypes[i];vec2 uv=baseUv;if(t==5){uv.x+=sin((uv.y* p.y+flintFrame*p.z)*6.28318)*p.x;}if(t==6){vec2 d=uv-vec2(.5);float r=length(d);uv+=normalize(d+vec2(.00001))*sin(r*p.y-flintFrame*p.z)*p.x;}if(t==17){uv+=vec2(sin(uv.y*p.y+flintFrame*p.z),cos(uv.x*p.y-flintFrame*p.z))*p.x;}if(t==8){if(p.x<.5)uv.x=abs(uv.x-.5)*2.0;else uv.y=abs(uv.y-.5)*2.0;}if(t==7){float cell=max(2.0,p.x);uv=floor(uv*cell)/cell;}vec4 sampleColor=texture2D(map,uv);if(t==1||t==2||t==3){float r=p.x*(t==3?3.0:1.0);vec4 sum=flintPremultSample(uv)*(t==1?4.0:1.0);
sum+=flintPremultSample(uv+vec2(r,0.0));sum+=flintPremultSample(uv-vec2(r,0.0));
sum+=flintPremultSample(uv+vec2(0.0,r));sum+=flintPremultSample(uv-vec2(0.0,r));
sum+=flintPremultSample(uv+vec2(r*.7,r*.7));sum+=flintPremultSample(uv-vec2(r*.7,r*.7));
sum+=flintPremultSample(uv+vec2(-r*.7,r*.7));sum+=flintPremultSample(uv+vec2(r*.7,-r*.7));
sum/=(t==1?12.0:9.0);
if(t==3){float halo=max(0.0,sum.a-c.a)*p.y;float alpha=clamp(c.a+halo,0.0,1.0);
vec3 energy=c.rgb*c.a+sum.rgb*p.y;c=vec4(energy/max(.00001,c.a+sum.a*p.y),alpha);}
else {vec4 blurred=vec4(sum.rgb/max(.00001,sum.a),sum.a);c=mix(c,blurred,clamp(p.y,0.0,1.0));}}else if(t==4){float a=p.x;vec2 d=vec2(cos(p.y),sin(p.y))*a;vec4 rr=texture2D(map,baseUv+d),bb=texture2D(map,baseUv-d);c=vec4(rr.r,c.g,bb.b,c.a);}else if(t==5||t==6||t==17)c=sampleColor;else if(t==7)c=sampleColor;else if(t==8)c=texture2D(map,uv);else if(t==9){vec3 key=flintEffectColors[i];float dist=distance(c.rgb,key);float matte=smoothstep(p.x,p.x+p.y,dist);c.a*=matte;float spill=max(0.0,c.g-max(c.r,c.b));c.g-=spill*p.z;}else if(t==10){float n=fract(sin(dot(baseUv*vec2(127.1,311.7)+flintFrame+p.y,vec2(12.9898,78.233)))*43758.5453)-.5;c.rgb+=n*p.x;}else if(t==11){float line=1.0-p.x*(.5+.5*sin(baseUv.y*p.y*6.28318));c.rgb*=line;}else if(t==12)c.rgb=floor(c.rgb*p.x)/p.x;else if(t==13){vec3 s=vec3(dot(c.rgb,vec3(.393,.769,.189)),dot(c.rgb,vec3(.349,.686,.168)),dot(c.rgb,vec3(.272,.534,.131)));c.rgb=mix(c.rgb,s,p.x);}else if(t==14)c.rgb=mix(c.rgb,vec3(1.0)-c.rgb,p.x);else if(t==15)c.rgb=(c.rgb-.5)*p.y+.5+p.x;else if(t==16){float angle=p.x*6.28318;vec3 axis=normalize(vec3(1.0));c.rgb=c.rgb*cos(angle)+cross(axis,c.rgb)*sin(angle)+axis*dot(axis,c.rgb)*(1.0-cos(angle));}${LIBRARY_EFFECT_SHADER}${PROCEDURAL_SHADER}${OPTICAL_ANALOG_SHADER}${DISTORTION_SHADER}${COMPOSITING_SHADER}}if(flintTransition.x>0.0){int tt=int(flintTransition.x);float pr=clamp(flintTransition.y,0.0,1.0),role=mod(flintTransition.z,2.0),amp=clamp(flintTransition.w,0.0,2.0);float reverseDir=step(1.5,flintTransition.z);vec2 transitionUV=mix(baseUv,vec2(1.0-baseUv.x,baseUv.y),reverseDir);float edge=role>.5?pr:1.0-pr;if(pr<=0.0||pr>=1.0){c.a*=edge;return c;}if(tt==1)c.a*=edge;else if(tt==2||tt==3||tt==4){float dip=1.0-abs(pr*2.0-1.0);c.rgb=mix(c.rgb,flintTransitionColor,clamp(dip*amp,0.0,1.0));float showIncoming=step(.5,pr);c.a*=role>.5?showIncoming:1.0-showIncoming;}else if(tt==5||tt==6||tt==9||tt==12||tt==19||tt==20||tt==21){float pos=tt==9?transitionUV.x:tt==12?max(abs(transitionUV.x-.5),abs(transitionUV.y-.5))*2.0:(tt==6||tt==19)?1.0-transitionUV.x:tt==20?mix(baseUv.y,1.0-baseUv.y,reverseDir):tt==21?mix(1.0-baseUv.y,baseUv.y,reverseDir):transitionUV.x;float m=role>.5?1.0-smoothstep(pr-.025,pr+.025,pos):smoothstep(pr-.025,pr+.025,pos);c.a*=m;}else if(tt==10||tt==11){float d=tt==11?fract(atan(transitionUV.y-.5,transitionUV.x-.5)/6.283185+.5):length(baseUv-vec2(.5))*1.414;float m=role>.5?1.0-smoothstep(pr-.03,pr+.03,d):smoothstep(pr-.03,pr+.03,d);c.a*=m;}else if(tt==13){vec2 d=vec2(amp*.02,0.0)*(1.0-abs(pr-.5)*2.0);c=vec4(texture2D(map,baseUv+d).r,texture2D(map,baseUv).g,texture2D(map,baseUv-d).b,c.a);c.a*=edge;}else if(tt==14){float n=step(.7,fract(sin(baseUv.y*91.7+flintFrame*37.0)*43758.5));vec2 uv=baseUv+vec2((n-.5)*amp*.08,0.0);c=texture2D(map,uv);c.a*=edge;}else if(tt==15){vec2 d=baseUv-vec2(.5);c=texture2D(map,baseUv+normalize(d+vec2(.0001))*sin(length(d)*40.0-flintFrame*4.0)*amp*.02);c.a*=edge;}else if(tt==7||tt==8||tt==16||tt==17||tt==18){float spatial=role>.5?pr:1.0-pr;c.a*=spatial;}else if(tt==22){float n=fract(sin(dot(floor(baseUv*vec2(180.0,320.0)),vec2(12.9898,78.233)))*43758.5453);float reveal=step(n,pr);c.a*=role>.5?reveal:1.0-reveal;}else if(tt==23){vec2 grid=floor(baseUv*vec2(48.0,27.0));float n=fract(sin(dot(grid,vec2(41.7,91.3)))*43758.5);float reveal=step(n,pr);c.a*=role>.5?reveal:1.0-reveal;}else if(tt==24){float cells=mix(180.0,8.0,role>.5?pr:1.0-pr);vec2 uv=floor(baseUv*cells)/cells;c=mix(c,texture2D(map,uv),clamp(abs(pr-.5)*2.0,0.0,1.0)*clamp(amp,0.0,1.0)*0.75);c.a*=edge;}else if(tt==25){float d=length(baseUv-vec2(.5))*1.414;float ring=smoothstep(edge-.14,edge,d);c.a*=ring;c.rgb+=vec3(1.0,.45,.1)*(1.0-smoothstep(edge-.06,edge,d))*(1.0-ring)*amp;}else if(tt==26){float leak=sin(pr*3.14159);c.rgb+=vec3(1.0,.62,.25)*leak*amp*.75;c.a*=role>.5?pr:1.0-pr;}else if(tt==27){float flash=sin(pr*3.14159);c.rgb=mix(c.rgb,vec3(1.0),flash*clamp(amp,0.0,1.5));c.a*=role>.5?min(1.0,pr*3.0):max(0.0,1.0-(pr-.666)*3.0);}else if(tt==28){vec2 uv=baseUv;float w=(role>.5?1.0-pr:pr)*amp;uv.x+=sin(baseUv.y*18.0+flintFrame*3.0)*w*.09;uv.y+=cos(baseUv.x*14.0)*w*.05;c=texture2D(map,uv);c.a*=edge;}else if(tt==29){vec2 uv=baseUv+vec2(sin(baseUv.y*24.0+flintFrame*2.0),cos(baseUv.x*19.0-flintFrame*1.5))*.03*amp*(role>.5?1.0-pr:pr);c=texture2D(map,uv);c.a*=edge;}else if(tt==30){vec2 pv=baseUv-.5;float seg=1.0472;float a=atan(pv.y,pv.x);float r=length(pv);a=abs(mod(a,seg)-seg*.5);vec2 uv=vec2(cos(a),sin(a))*r+.5;c=mix(texture2D(map,uv),c,clamp(1.0-pr*2.0,0.0,1.0));c.a*=role>.5?pr:1.0-pr;}else if(tt==31){float n=fract(sin(dot(floor(baseUv*vec2(120.0,68.0)),vec2(12.9898,78.233))+floor(flintFrame*8.0))*43758.5);float reveal=step(n,pr);c.a*=role>.5?reveal:1.0-reveal;c.rgb+=vec3(1.0,.95,.85)*(1.0-smoothstep(0.0,.05,abs(n-pr)))*clamp(amp,0.0,1.0);}else if(tt==32){float strength=(1.0-abs(pr-.5)*2.0)*amp*.045;vec4 acc=vec4(0.0);for(int k=0;k<5;k++){float o=(float(k)/4.0-.5)*strength;acc+=texture2D(map,baseUv+vec2(o,0.0));}acc/=5.0;c=mix(c,acc,.8);c.a*=edge;}else if(tt==33){float n=fract(sin(dot(floor(baseUv*vec2(90.0,90.0)),vec2(12.9898,78.233)))*43758.5453);float reveal=smoothstep(-.1,.1,pr-n);c.a*=role>.5?reveal:1.0-reveal;}else if(tt==34){float v=(1.0-smoothstep(.05,.75,length(baseUv-.5)));c.a*=clamp(edge*v+edge*.35,0.0,1.0);}else if(tt==35){vec2 dv=baseUv-.5;float ang=atan(dv.y,dv.x);vec4 acc=vec4(0.0);for(int k=0;k<4;k++){float a=ang+(float(k)/4.0-.5)*.22*(1.0-abs(pr-.5)*2.0)*amp;acc+=texture2D(map,vec2(cos(a),sin(a))*length(dv)+.5);}acc/=4.0;c=mix(c,acc,.75);c.a*=edge;}else if(tt==36){float dir=sign(baseUv.x-.5);float sh=(role>.5?1.0-pr:pr)*clamp(amp,0.0,1.5);vec2 uv=baseUv+vec2(dir*sh*.35,0.0);c=texture2D(map,uv);c.a*=edge;}else if(tt==37){vec2 dv=baseUv-.5;float k=(1.0-abs(pr-.5)*2.0)*clamp(amp,0.0,1.5)*.12;vec4 acc=vec4(0.0);for(int i=0;i<4;i++){acc+=texture2D(map,baseUv+dv*(float(i)/3.0)*k);}acc/=4.0;c=mix(c,acc,.85);c.a*=edge;}else if(tt==38){float ang=.8+reverseDir*1.570796;vec2 dirv=vec2(cos(ang),sin(ang));float k=(1.0-abs(pr-.5)*2.0)*clamp(amp,0.0,1.5)*.1;vec4 acc=vec4(0.0);for(int i=0;i<4;i++){acc+=texture2D(map,baseUv+dirv*(float(i)/3.0-.5)*k);}acc/=4.0;c=mix(c,acc,.8);c.a*=edge;}${LIBRARY_TRANSITION_SHADER}}return c;}`}

/** Evaluate each sparse parameter independently. Outside keys, hold endpoints. */
export function animatedEffectParams(effect:EffectInstance,frame:number):Record<string,number|string>{
  const output={...effect.params},keys=canonicalFxKeys(effect.keys);
  frame=Number.isFinite(frame)?frame:0;
  for(const param of new Set([...Object.keys(effect.params),...keys.flatMap(k=>Object.keys(k.params))])){
    const track=keys.filter(k=>k.params[param]!==undefined);
    if(!track.length)continue;
    let a=track[0],b=track[track.length-1];
    if(frame<=a.frame)b=a;
    else if(frame>=b.frame)a=b;
    else for(let i=1;i<track.length;i++)if(frame<=track[i].frame){a=track[i-1];b=track[i];break}
    const av=a.params[param],bv=b.params[param],t=a===b?0:fxEase((frame-a.frame)/(b.frame-a.frame),a.curves?.[param]);
    if(typeof av==='number'&&typeof bv==='number')output[param]=av+(bv-av)*t;
    else if(/^#[0-9a-f]{6}$/i.test(String(av))&&/^#[0-9a-f]{6}$/i.test(String(bv))){
      const ac=hexColor(av),bc=hexColor(bv);
      output[param]='#'+ac.map((v,i)=>Math.round((v+(bc[i]-v)*t)*255).toString(16).padStart(2,'0')).join('');
    }else output[param]=av;
  }
  return output;
}
/** Existing animated parameters auto-key edits; unanimated values remain static. */
export function editEffectParam(effect:EffectInstance,key:string,value:number|string,frame:number,keyframe=false):EffectInstance{
  if(!Number.isFinite(frame)||typeof value==='number'&&!Number.isFinite(value))return effect;
  const params={...effect.params,[key]:value},track=canonicalFxKeys(effect.keys);
  if(!keyframe&&!track.some(k=>k.params[key]!==undefined))return {...effect,params};
  const at=track.find(k=>k.frame===frame);
  const keys=[...track.filter(k=>k.frame!==frame),{...at,frame,params:{...at?.params,[key]:value}}].sort((a,b)=>a.frame-b.frame);
  return {...effect,params,keys};
}
/** Scalar packing shared by preview/export; every declared parameter has a slot. */
export function effectVector(effect:EffectInstance,frame:number):[number,number,number,number]{
  const v=animatedEffectParams(effect,frame),def=EFFECTS.find(d=>d.id===effect.type);
  const n=(key:string,fallback=0)=>{
    const spec=def?.params.find(p=>p.key===key),raw=v[key];
    const value=typeof raw==='number'&&Number.isFinite(raw)?raw:typeof spec?.initial==='number'?spec.initial:fallback;
    return Math.max(spec?.min??-1e6,Math.min(spec?.max??1e6,value));
  };
  const finishing=finishingVector(effect,v);if(finishing)return finishing;
  const energy=energyVector(effect,v);if(energy)return energy;
  const stylization=stylizationVector(effect,v);if(stylization)return stylization;
  const blur=advancedBlurVector(effect,v);if(blur)return blur;
  const spatial=spatialVector(effect,v);if(spatial)return spatial;
  const composite=compositingVector(effect,v);if(composite)return composite;
  const distortion=distortionVector(effect,v);if(distortion)return distortion;
  const temporal=temporalVector(effect,v);if(temporal)return temporal;
  const optical=opticalAnalogVector(effect,v);if(optical)return optical;
  const procedural=proceduralVector(effect,v);if(procedural)return procedural;
  const library=libraryEffectVector(effect,v);if(library)return library;
  switch(effect.type){
    case 'gaussian-blur':case 'box-blur':return[n('radius'),1,0,0];
    case 'glow':return[n('radius'),n('strength'),0,0];
    case 'rgb-split':return[n('offset'),n('angle')*Math.PI/180,0,0];
    case 'wave-warp':case 'ripple':return[n('amplitude'),n('frequency'),n('speed'),0];
    case 'turbulence':return[n('amount'),n('frequency'),n('speed'),0];
    case 'pixelate':return[n('size'),0,0,0];
    case 'mirror':return[n('axis'),0,0,0];
    case 'chroma-key':return[n('tolerance'),n('softness'),n('spill'),0];
    case 'film-grain':return[n('amount'),n('seed'),0,0];
    case 'scanlines':return[n('strength'),n('frequency'),0,0];
    case 'posterize':return[n('levels'),0,0,0];
    case 'brightness-contrast':return[n('brightness'),n('contrast',1),0,0];
    case 'hue-shift':return[n('amount'),0,0,0];
    default:return[n('strength'),1,0,0];
  }
}
