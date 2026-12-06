import {BATCH_EFFECTS,batchEffectVector,BATCH_EFFECT_SHADER} from './effectLibraryBatch';
import type {EffectDefinition,EffectInstance} from './effects';
import {GRADING_EFFECTS,COLOR_MATTE,LUT_EFFECT,gradingEffectVector,GRADING_EFFECT_SHADER} from './colorGrading';
const kinds=['video','image','text','shape','group','particle','adjustment'];
const number=(key:string,label:string,initial:number,min:number,max:number,step=.01)=>({key,label,initial,min,max,step});
const color=(initial:string)=>({key:'keyColor',label:'Color',initial,type:'color' as const});
/** A bounded batch of distinct operations, not renamed combinations or aliases. */
export const LIBRARY_EFFECTS:EffectDefinition[]=[
 {id:'saturation',name:'Saturation',category:'Color',description:'Adjust chroma around luminance',shader:18,kinds,params:[number('amount','Amount',.25,0,2)]},
 {id:'exposure',name:'Exposure',category:'Color',description:'Linear-light exposure in stops',shader:19,kinds,params:[number('stops','Stops',.6,-3,3)]},
 {id:'gamma',name:'Gamma',category:'Color',description:'Power-curve tonal adjustment',shader:20,kinds,params:[number('gamma','Gamma',.7,.2,3)]},
 {id:'color-tint',name:'Color Tint',category:'Color',description:'Luminance-preserving color wash',shader:21,kinds,params:[number('strength','Strength',.7,0,1),color('#6688cc')]},
 {id:'vignette',name:'Vignette',category:'Lighting',description:'Soft composition-centered edge darkening',shader:22,kinds,params:[number('strength','Strength',.7,0,1),number('radius','Inner radius',.05,0,.9),number('softness','Softness',.35,.01,.8)]},
 {id:'solarize',name:'Solarize',category:'Color',description:'Invert channels above a threshold',shader:23,kinds,params:[number('threshold','Threshold',.45,0,1),number('strength','Strength',1,0,1)]},
 {id:'luma-threshold',name:'Luma Threshold',category:'Stylization',description:'Two-tone luminance matte',shader:24,kinds,params:[number('threshold','Threshold',.4,0,1),number('softness','Softness',.025,.001,.3)]},
 {id:'emboss',name:'Emboss',category:'Stylization',description:'Directional relief from image gradients',shader:25,kinds,params:[number('strength','Strength',1,0,3),number('radius','Radius',.012,.001,.05,.001)]},
 {id:'edge-detect',name:'Edge Detect',category:'Stylization',description:'Symmetric luminance gradient edges',shader:26,kinds,params:[number('strength','Strength',1.8,0,4),number('radius','Radius',.012,.001,.05,.001)]},
 {id:'swirl',name:'Swirl',category:'Distortion',description:'Radially weighted angular displacement',shader:27,kinds,params:[number('angle','Angle',90,-180,180,1),number('radius','Radius',.65,.1,1)]},
 {id:'bulge',name:'Bulge / Pinch',category:'Distortion',description:'Signed radial lens displacement',shader:28,kinds,params:[number('amount','Amount',.6,-1,1),number('radius','Radius',.65,.1,1)]},
 {id:'checker-pattern',name:'Checker Pattern',category:'Procedural',description:'Parameterized two-dimensional checker overlay',shader:29,kinds,params:[number('cells','Cells',12,2,64,1),number('strength','Strength',.35,0,1),color('#ded2b7')]},
 ...BATCH_EFFECTS,
 ...GRADING_EFFECTS,
 COLOR_MATTE,
 LUT_EFFECT,
];

/** All fields fit the existing scalar/color uniforms and sparse keyframe model. */
export function libraryEffectVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined{
 const grade=gradingEffectVector(effect,v);if(grade)return grade;
 const batch=batchEffectVector(effect,v);if(batch)return batch;
 const n=(key:string,fallback=0)=>Number(v[key]??fallback);
 switch(effect.type){
  case 'saturation':return[n('amount',1),0,0,0];
  case 'exposure':return[n('stops'),0,0,0];
  case 'gamma':return[n('gamma',1),0,0,0];
  case 'color-tint':return[n('strength'),0,0,0];
  case 'vignette':return[n('strength'),n('radius',.05),n('softness',.35),0];
  case 'solarize':return[n('threshold',.45),n('strength',1),0,0];
  case 'luma-threshold':return[n('threshold',.4),n('softness',.025),0,0];
  case 'emboss':case 'edge-detect':return[n('strength',1),n('radius',.012),0,0];
  case 'swirl':return[n('angle')*Math.PI/180,n('radius',.65),0,0];
  case 'bulge':return[n('amount'),n('radius',.65),0,0];
  case 'checker-pattern':return[n('cells',12),n('strength'),0,0];
 }
}

/** Appended inside flintApply's ordinary-effect loop; transition IDs are separate. */
export const LIBRARY_EFFECT_SHADER=`
else if(t==18){
 float y=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(y),c.rgb,p.x);
}else if(t==19){
 c.rgb*=exp2(p.x);
}else if(t==20){
 c.rgb=pow(max(c.rgb,vec3(0.0)),vec3(1.0/max(.01,p.x)));
}else if(t==21){
 float y=dot(c.rgb,vec3(.2126,.7152,.0722));
 vec3 tint=flintEffectColors[i];float light=max(.001,dot(tint,vec3(.2126,.7152,.0722)));
 c.rgb=mix(c.rgb,y*tint/light,clamp(p.x,0.0,1.0));
}else if(t==22){
 float d=length(baseUv-vec2(.5));float v=smoothstep(p.y,p.y+max(.001,p.z),d);
 c.rgb*=1.0-clamp(p.x,0.0,1.0)*v;
}else if(t==23){
 vec3 inv=mix(c.rgb,vec3(1.0)-c.rgb,step(vec3(p.x),c.rgb));
 c.rgb=mix(c.rgb,inv,clamp(p.y,0.0,1.0));
}else if(t==24){
 float y=dot(c.rgb,vec3(.2126,.7152,.0722));
 c.rgb=vec3(smoothstep(p.x-max(.0001,p.y),p.x+max(.0001,p.y),y));
}else if(t==25){
 vec2 d=vec2(p.y);vec4 a=flintPremultSample(baseUv-d),b=flintPremultSample(baseUv+d);
 float relief=dot(b.rgb-a.rgb,vec3(.2126,.7152,.0722))*p.x;
 c.rgb=vec3(.5+relief);
}else if(t==26){
 vec4 l=flintPremultSample(baseUv-vec2(p.y,0.0)),r=flintPremultSample(baseUv+vec2(p.y,0.0));
 vec4 b=flintPremultSample(baseUv-vec2(0.0,p.y)),u=flintPremultSample(baseUv+vec2(0.0,p.y));
 vec3 w=vec3(.2126,.7152,.0722);
 c.rgb=vec3(length(vec2(dot(r.rgb-l.rgb,w),dot(u.rgb-b.rgb,w)))*p.x);
}else if(t==27||t==28){
 vec2 d=baseUv-vec2(.5);float r=length(d),radius=max(.001,p.y);
 float weight=max(0.0,1.0-r/radius);vec2 lookup=baseUv;
 if(t==27){
  float a=p.x*weight*weight;float cs=cos(a),sn=sin(a);
  lookup=vec2(cs*d.x-sn*d.y,sn*d.x+cs*d.y)+vec2(.5);
 }else{
  lookup=d*(1.0-clamp(p.x,-1.0,1.0)*weight*weight)+vec2(.5);
 }
 c=texture2D(map,lookup);
 c.a*=step(0.0,lookup.x)*step(lookup.x,1.0)*step(0.0,lookup.y)*step(lookup.y,1.0);
}else if(t==29){
 vec2 grid=floor(baseUv*max(2.0,p.x));
 float cell=mod(grid.x+grid.y,2.0);c.rgb=mix(c.rgb,flintEffectColors[i],cell*clamp(p.y,0.0,1.0));
}
${BATCH_EFFECT_SHADER}
${GRADING_EFFECT_SHADER}
`;
