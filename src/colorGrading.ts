import type {EffectDefinition,EffectInstance,EffectParam} from './effects';

const kinds=['video','image','text','shape','group','particle','adjustment'];
const n=(key:string,label:string,initial:number,min:number,max:number,step=.01):EffectParam=>({key,label,initial,min,max,step});

// IDs 62–65 extend the existing shader namespace; old IDs remain stable.
// Defaults are deliberately visible, like the existing effect library.
export const GRADING_EFFECTS:EffectDefinition[]=[
 {id:'grade-levels',name:'Levels',category:'Color',description:'Remap input black/white, gamma and output white in linear RGB',shader:62,kinds,params:[
  n('black','Input black',.08,0,.95),n('white','Input white',.84,.05,1),n('gamma','Midtone gamma',1.25,.2,3),n('output','Output white',.9,.1,1)]},
 {id:'grade-rgb-curve',name:'RGB Curve',category:'Color',description:'Four-segment tonal curve; channel 0 RGB, 1 red, 2 green, 3 blue',shader:63,kinds,params:[
  n('quarter','25% output',.13,0,1),n('middle','50% output',.57,0,1),n('threeQuarter','75% output',.92,0,1),n('channel','Channel (0 RGB / 1 R / 2 G / 3 B)',0,0,3,1)]},
 {id:'grade-tonal-range',name:'Tonal Range',category:'Color',description:'Independent luminance-weighted shadows, midtones and highlights',shader:64,kinds,params:[
  n('shadows','Shadows',.25,-1,1),n('midtones','Midtones',-.2,-1,1),n('highlights','Highlights',-.3,-1,1),n('pivot','Midtone pivot',.45,.15,.85)]},
 {id:'grade-rgb-balance',name:'Tonal RGB Balance',category:'Color',description:'Signed RGB offsets restricted to shadows, midtones or highlights',shader:65,kinds,params:[
  n('red','Red / cyan',.28,-1,1),n('green','Green / magenta',-.1,-1,1),n('blue','Blue / yellow',.12,-1,1),n('range','Range (0 shadows / 1 mids / 2 highs)',0,0,2,1)]},
];

export const LUT_EFFECT:EffectDefinition={id:'grade-lut',name:'3D LUT',category:'Color',description:'Apply an imported SDR 3D CUBE look or built-in warm film look',shader:67,kinds,params:[n('strength','Strength',.8,0,1)]};
export const COLOR_MATTE:EffectDefinition={id:'color-matte',name:'Color Matte',category:'Keying',description:'Key a selected background across lighting changes, with luminance weight, soft edges and color-aware spill suppression',shader:66,kinds:['video','image'],params:[{key:'keyColor',label:'Background color',initial:'#00ff00',type:'color'},n('tolerance','Tolerance',.28,0,1),n('softness','Edge softness',.12,.005,.5),n('luma','Luminance weight',.2,0,1),n('spill','Spill suppression',.6,0,1)]};
export function gradingEffectVector(effect:EffectInstance,values:Record<string,number|string>):[number,number,number,number]|undefined{
 if(effect.type===LUT_EFFECT.id){const n=Number(values.strength??.8);return [Number.isFinite(n)?Math.max(0,Math.min(1,n)):.8,0,0,0]}
 if(effect.type===COLOR_MATTE.id){const v=COLOR_MATTE.params.filter(p=>p.type!=='color').map(p=>{const x=Number(values[p.key]??p.initial);return Math.max(p.min!,Math.min(p.max!,Number.isFinite(x)?x:Number(p.initial)))});return [v[0],v[1],v[2],v[3]]}
 const def=GRADING_EFFECTS.find(d=>d.id===effect.type);
 if(!def)return;
 const packed=def.params.map(p=>{
  const value=Number(values[p.key]??p.initial);
  const safe=Number.isFinite(value)?value:Number(p.initial);
  const bounded=Math.max(p.min!,Math.min(p.max!,safe));
  return p.step===1?Math.round(bounded):bounded;
 });
 return [packed[0],packed[1],packed[2],packed[3]];
}

/** Straight-alpha, linear RGB. Only RGB is altered; mask/alpha remain intact. */
export const GRADING_EFFECT_SHADER=`
else if(t==62){
 float lo=clamp(p.x,0.0,.95),hi=max(lo+.01,clamp(p.y,.05,1.0));
 vec3 levels=clamp((c.rgb-vec3(lo))/(hi-lo),0.0,1.0);
 c.rgb=pow(levels,vec3(1.0/max(.2,p.z)))*p.w;
}else if(t==63){
 vec3 value=clamp(c.rgb,0.0,1.0);
 vec3 first=mix(vec3(0.0),vec3(p.x),clamp(value*4.0,0.0,1.0));
 vec3 second=mix(vec3(p.x),vec3(p.y),clamp((value-.25)*4.0,0.0,1.0));
 vec3 third=mix(vec3(p.y),vec3(p.z),clamp((value-.5)*4.0,0.0,1.0));
 vec3 fourth=mix(vec3(p.z),vec3(1.0),clamp((value-.75)*4.0,0.0,1.0));
 vec3 curve=mix(mix(first,second,step(vec3(.25),value)),mix(third,fourth,step(vec3(.75),value)),step(vec3(.5),value));
 int channel=int(p.w+.5);
 if(channel==0)c.rgb=curve;
 else if(channel==1)c.r=curve.r;
 else if(channel==2)c.g=curve.g;
 else c.b=curve.b;
}else if(t==64){
 float luma=clamp(dot(c.rgb,vec3(.2126,.7152,.0722)),0.0,1.0);
 float shadows=1.0-smoothstep(0.0,p.w,luma);
 float highlights=smoothstep(p.w,1.0,luma);
 float mids=1.0-shadows-highlights;
 float change=(p.x*shadows+p.y*mids+p.z*highlights)*.45;
 c.rgb=clamp(c.rgb+vec3(change),0.0,1.0);
}else if(t==65){
 float luma=clamp(dot(c.rgb,vec3(.2126,.7152,.0722)),0.0,1.0);
 float low=1.0-smoothstep(0.0,.55,luma),high=smoothstep(.45,1.0,luma);
 int band=int(p.w+.5);
 float weight=band==0?low:band==2?high:max(0.0,1.0-low-high);
 c.rgb=clamp(c.rgb+p.xyz*weight*.45,0.0,1.0);
}else if(t==66){
 vec3 weights=vec3(.2126,.7152,.0722),key=flintEffectColors[i];
 key=mix(key/12.92,pow((key+.055)/1.055,vec3(2.4)),step(vec3(.04045),key));
 // Normalize chromatic screen colors by their peak intensity so a
 // shadowed green screen is still green, not an unrelated dark RGB color.
 // Neutral keys instead use absolute RGB distance (black/white/gray).
 vec3 rgb=clamp(c.rgb,0.0,1.0);
 float y=dot(rgb,weights),ky=dot(key,weights);
 float peak=max(rgb.r,max(rgb.g,rgb.b)),kp=max(key.r,max(key.g,key.b));
 float sat=kp-min(key.r,min(key.g,key.b));
 vec3 chroma=rgb-vec3(y),kc=key-vec3(ky);
 vec3 rel=rgb/max(.015,peak),kr=key/max(.015,kp);
 vec3 delta=rel-kr;
 float chromatic=sqrt(dot(delta,delta)+p.z*(y-ky)*(y-ky));
 float neutral=length(rgb-key);
 float dist=mix(neutral,chromatic,smoothstep(.015,.12,sat));
 float keep=smoothstep(p.x,p.x+max(.005,p.y),dist);
 // Spill suppression follows the actual key color rather than assuming
 // green, and has no influence for a neutral key.
 float projection=max(0.0,dot(chroma,kc)/max(.0001,dot(kc,kc)));
 c.rgb=clamp(rgb-kc*projection*p.w*(1.0-smoothstep(p.x,p.x+max(.005,p.y)*3.0,dist)),0.0,1.0);
 c.a*=keep;
}else if(t==67){
 vec3 v=clamp(c.rgb,0.0,1.0);
 vec3 srgb=mix(v*12.92,1.055*pow(v,vec3(1.0/2.4))-.055,step(vec3(.0031308),v));
 vec3 graded;
 if(flintLutSize>1.0){
 float n=flintLutSize;vec3 q=clamp((srgb-flintLutMin)/max(flintLutMax-flintLutMin,vec3(.00001)),0.0,1.0)*(n-1.0);
 float lo=floor(q.b),hi=min(lo+1.0,n-1.0);
 vec2 uv0=vec2((lo*n+q.r+.5)/(n*n),(q.g+.5)/n);
 vec2 uv1=vec2((hi*n+q.r+.5)/(n*n),(q.g+.5)/n);
 graded=mix(texture2D(flintLut,uv0).rgb,texture2D(flintLut,uv1).rgb,fract(q.b));
 }else graded=clamp(vec3(pow(srgb.r,.87)*.96+.035,pow(srgb.g,1.08)*.96+.012,pow(srgb.b,1.22)*.88+.07),0.0,1.0);
 graded=mix(graded/12.92,pow((graded+.055)/1.055,vec3(2.4)),step(vec3(.04045),graded));
 c.rgb=mix(c.rgb,graded,p.x);
}
`;
