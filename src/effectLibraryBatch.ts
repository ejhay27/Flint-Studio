import type {EffectDefinition,EffectInstance} from './effects';

const kinds=['video','image','text','shape','group','particle','adjustment'];
const amount={key:'amount',label:'Amount',initial:.65,min:0,max:1,step:.01};
const scale=(label:string,initial:number,min:number,max:number,step=.01)=>({key:'scale',label,initial,min,max,step});
const tint={key:'keyColor',label:'Color',initial:'#e9a458',type:'color' as const};
/** Separate algorithms, not strength/color variants sold as additional effects. */
export const BATCH_EFFECTS:EffectDefinition[]=[
 {id:'vibrance',name:'Vibrance',category:'Color',description:'Boost low-chroma colors while protecting saturated colors',shader:30,kinds,params:[amount]},
 {id:'temperature',name:'Temperature',category:'Color',description:'Warm/cool channel adaptation around neutral',shader:31,kinds,params:[amount,scale('Warmth',.6,-1,1)]},
 {id:'channel-mixer',name:'Channel Mixer',category:'Color',description:'Cross-feed channels with a luminance contribution',shader:32,kinds,params:[amount,scale('Cross-feed',.55,0,1)]},
 {id:'duotone',name:'Duotone',category:'Color',description:'Map luminance between ink and a complementary shadow color',shader:33,kinds,params:[amount,tint]},
 {id:'split-tone',name:'Split Tone',category:'Color',description:'Tint shadows and highlights with opposing colors',shader:34,kinds,params:[amount,tint,scale('Balance',.45,.05,.95)]},
 {id:'bleach-bypass',name:'Bleach Bypass',category:'Color',description:'Desaturate through a luminance overlay blend',shader:35,kinds,params:[amount]},
 {id:'selective-color',name:'Selective Color',category:'Color',description:'Preserve a chosen hue while desaturating other colors',shader:36,kinds,params:[amount,tint,scale('Hue tolerance',.35,.05,1)]},
 {id:'color-balance',name:'Color Balance',category:'Color',description:'Tonal-weighted RGB lift in shadows and highlights',shader:37,kinds,params:[amount,tint]},
 {id:'halftone',name:'Halftone',category:'Stylization',description:'Ink-dot radius follows sampled cell luminance',shader:38,kinds,params:[amount,scale('Cells',32,8,80,1)]},
 {id:'crosshatch',name:'Crosshatch',category:'Stylization',description:'Luminance-controlled crossing ink strokes',shader:39,kinds,params:[amount,scale('Line density',44,8,96,1)]},
 {id:'toon',name:'Toon',category:'Stylization',description:'Quantized colors with image-gradient ink outlines',shader:40,kinds,params:[amount,scale('Levels',4,2,12,1)]},
 {id:'pencil',name:'Pencil',category:'Stylization',description:'Color-dodge local contrast on paper',shader:41,kinds,params:[amount,scale('Radius',.012,.002,.05,.001)]},
 {id:'contour-lines',name:'Contour Lines',category:'Stylization',description:'Periodic luminance isolines over the source',shader:42,kinds,params:[amount,scale('Contours',9,3,24,1)]},
 {id:'glyph-mosaic',name:'Glyph Mosaic',category:'Stylization',description:'Cell luminance selects geometric line glyphs',shader:43,kinds,params:[amount,scale('Cells',24,8,60,1)]},
 {id:'ordered-dither',name:'Ordered Dither',category:'Stylization',description:'Four-level ordered threshold screen',shader:44,kinds,params:[amount,scale('Dot density',64,12,160,1)]},
 {id:'stipple',name:'Stipple',category:'Stylization',description:'Luminance-dependent deterministic ink point coverage',shader:45,kinds,params:[amount,scale('Dot density',70,16,160,1)]},
 {id:'barrel-lens',name:'Barrel Lens',category:'Distortion',description:'Polynomial radial lens with transparent outside bounds',shader:46,kinds,params:[amount,scale('Curvature',.8,-1,1)]},
 {id:'keystone',name:'Keystone',category:'Perspective',description:'Projective trapezoid correction',shader:47,kinds,params:[amount,scale('Perspective',.65,-.9,.9)]},
 {id:'polar-map',name:'Polar Map',category:'Distortion',description:'Wrap rectangular texture coordinates into polar space',shader:48,kinds,params:[amount,scale('Seam rotation',.17,0,1)]},
 {id:'cylindrical-lens',name:'Cylindrical Lens',category:'Distortion',description:'Cylindrical horizontal projection',shader:49,kinds,params:[amount,scale('Arc',1.2,.2,2.8)]},
 {id:'zigzag',name:'Zigzag',category:'Distortion',description:'Triangle-wave horizontal displacement',shader:50,kinds,params:[amount,scale('Teeth',9,2,30,1)]},
 {id:'luma-displace',name:'Luma Displace',category:'Distortion',description:'Source luminance drives two-axis texture displacement',shader:51,kinds,params:[amount,scale('Distance',.18,.01,.4)]},
 {id:'tile-offset',name:'Tile Offset',category:'Distortion',description:'Staggered repeating bricks with independent row offsets',shader:52,kinds,params:[amount,scale('Tiles',3,2,12,1)]},
 {id:'kaleidoscope-fx',name:'Kaleidoscope',category:'Distortion',description:'Fold radial sectors into a mirrored image',shader:53,kinds,params:[amount,scale('Sectors',7,3,16,1)]},
 {id:'grid-overlay',name:'Grid Overlay',category:'Procedural',description:'Antialiased orthogonal line grid',shader:54,kinds,params:[amount,scale('Cells',14,3,48,1),tint]},
 {id:'concentric-rings',name:'Concentric Rings',category:'Procedural',description:'Composition-centered circular line field',shader:55,kinds,params:[amount,scale('Rings',17,3,48,1),tint]},
 {id:'starburst',name:'Starburst',category:'Lighting',description:'Angular alternating light sectors with radial falloff',shader:56,kinds,params:[amount,scale('Rays',11,3,32,1),tint]},
 {id:'hex-grid',name:'Hex Grid',category:'Procedural',description:'Hexagonal lattice edges over the source',shader:57,kinds,params:[amount,scale('Cells',13,3,36,1),tint]},
 {id:'cellular',name:'Cellular',category:'Procedural',description:'Deterministic nearest-site cellular shading',shader:58,kinds,params:[amount,scale('Cells',9,3,24,1),tint]},
 {id:'fractal-fog',name:'Fractal Fog',category:'Procedural',description:'Three-octave interpolated value-noise atmosphere',shader:59,kinds,params:[amount,scale('Scale',6,2,20),tint]},
 {id:'spotlight',name:'Spotlight',category:'Lighting',description:'Off-axis elliptical light pool with exposure falloff',shader:60,kinds,params:[amount,scale('Radius',.55,.15,1),tint]},
 {id:'light-rays',name:'Light Rays',category:'Lighting',description:'Directional radial accumulation of source highlights',shader:61,kinds,params:[amount,scale('Length',.35,.05,.8),tint]},
];

export function batchEffectVector(effect:EffectInstance,v:Record<string,number|string>):[number,number,number,number]|undefined {
 if(!BATCH_EFFECTS.some(d=>d.id===effect.type))return;
 return [Number(v.amount??0),Number(v.scale??0),0,0];
}

/** Appended inside the existing ordered, isolated compositor effect pass. */
export const BATCH_EFFECT_SHADER=`
else if(t>=30&&t<=61){
 float a=clamp(p.x,0.0,1.0),y=dot(c.rgb,vec3(.2126,.7152,.0722));
 vec3 ink=flintEffectColors[i],outColor=c.rgb;
 if(t==30){
  float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  outColor=mix(vec3(y),c.rgb,1.0+a*(1.0-sat)*1.8);
 }else if(t==31){
  outColor=c.rgb*vec3(1.0+p.y*.4,1.0-abs(p.y)*.08,1.0-p.y*.4);
 }else if(t==32){
  outColor=mix(c.rgb,c.gbr*.8+vec3(y)*.2,p.y);
 }else if(t==33){
  outColor=mix((vec3(1.0)-ink)*.22,ink,clamp(y,0.0,1.0));
 }else if(t==34){
  float hi=smoothstep(p.y-.2,p.y+.2,y);
  outColor=c.rgb+(mix(vec3(1.0)-ink,ink,hi)-.5)*.7;
 }else if(t==35){
  vec3 overlay=mix(2.0*c.rgb*y,1.0-2.0*(1.0-c.rgb)*(1.0-y),step(vec3(.5),c.rgb));
  outColor=mix(vec3(y),overlay,.55);
 }else if(t==36){
  vec3 hue=c.rgb-vec3(y),target=ink-vec3(dot(ink,vec3(.2126,.7152,.0722)));
  float cosine=dot(hue,target)/max(.0001,length(hue)*length(target));
  float keep=smoothstep(1.0-p.y*2.0,1.0-p.y*.4,cosine);
  outColor=mix(vec3(y),c.rgb,keep);
 }else if(t==37){
  outColor=c.rgb+(ink-.5)*(vec3(1.0)-c.rgb)*.6-(ink.bgr-.5)*c.rgb*.3;
 }else if(t==38){
  vec2 cell=floor(baseUv*p.y),q=fract(baseUv*p.y)-.5;
  vec3 s=texture2D(map,(cell+.5)/p.y).rgb;
  float l=dot(s,vec3(.2126,.7152,.0722));
  outColor=vec3(smoothstep(sqrt(max(0.0,1.0-l))*.65-.035,sqrt(max(0.0,1.0-l))*.65+.035,length(q)));
 }else if(t==39){
  float h1=1.0-smoothstep(.07,.14,abs(fract((baseUv.x+baseUv.y)*p.y)-.5));
  float h2=1.0-smoothstep(.07,.14,abs(fract((baseUv.x-baseUv.y)*p.y)-.5));
  outColor=vec3(1.0-max(h1*(1.0-smoothstep(.1,.85,y)),h2*(1.0-smoothstep(.05,.5,y))));
 }else if(t==40){
  vec3 dx=texture2D(map,baseUv+vec2(.006,0.0)).rgb-texture2D(map,baseUv-vec2(.006,0.0)).rgb;
  vec3 dy=texture2D(map,baseUv+vec2(0.0,.006)).rgb-texture2D(map,baseUv-vec2(0.0,.006)).rgb;
  float edge=smoothstep(.12,.4,length(dx)+length(dy));
  outColor=floor(c.rgb*p.y+.5)/p.y*(1.0-edge*.9);
 }else if(t==41){
  float l=0.0;
  l+=dot(texture2D(map,baseUv+vec2(p.y,0.0)).rgb,vec3(.2126,.7152,.0722));
  l+=dot(texture2D(map,baseUv-vec2(p.y,0.0)).rgb,vec3(.2126,.7152,.0722));
  l+=dot(texture2D(map,baseUv+vec2(0.0,p.y)).rgb,vec3(.2126,.7152,.0722));
  l+=dot(texture2D(map,baseUv-vec2(0.0,p.y)).rgb,vec3(.2126,.7152,.0722));
  outColor=vec3(clamp(y/max(.025,l*.25),0.0,1.0));
 }else if(t==42){
  float line=1.0-smoothstep(.04,.13,abs(fract(y*p.y)-.5));
  outColor=c.rgb*(1.0-line*.9);
 }else if(t==43){
  vec2 q=fract(baseUv*p.y)-.5;
  float l=dot(texture2D(map,(floor(baseUv*p.y)+.5)/p.y).rgb,vec3(.2126,.7152,.0722));
  float glyph=1.0-smoothstep(.06,.12,abs(q.y));
  glyph=max(glyph,(1.0-smoothstep(.06,.12,abs(q.x)))*step(.3,l));
  glyph=max(glyph,(1.0-smoothstep(.05,.1,abs(q.x-q.y)))*step(.6,l));
  outColor=vec3(glyph*(.3+l*.7));
 }else if(t==44){
  vec2 cell=mod(floor(baseUv*p.y),2.0);
  float threshold=(cell.x*2.0+cell.y*3.0-4.0*cell.x*cell.y+.5)/4.0;
  outColor=step(vec3(threshold),c.rgb);
 }else if(t==45){
  vec2 cell=floor(baseUv*p.y),q=fract(baseUv*p.y)-.5;
  float n=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
  float dotMask=1.0-smoothstep(.24,.32,length(q));
  outColor=vec3(1.0-dotMask*step(y,n));
 }else if(t>=46&&t<=53){
  vec2 q=baseUv-.5,lookup=baseUv;
  if(t==46)lookup=.5+q*(1.0+p.y*dot(q,q)*2.0);
  else if(t==47)lookup=vec2(q.x/max(.1,1.0+p.y*q.y*1.7),q.y)+.5;
  else if(t==48)lookup=vec2(fract(atan(q.y,q.x)/6.283185+.5+p.y),length(q)*1.414214);
  else if(t==49)lookup=vec2(sin(q.x*p.y)/max(.01,2.0*sin(p.y*.5))+.5,baseUv.y);
  else if(t==50)lookup.x+=(abs(fract(baseUv.y*p.y)*2.0-1.0)-.5)*.24;
  else if(t==51)lookup+=vec2(y-.5,.5-y*y)*p.y;
  else if(t==52){
   vec2 tiled=baseUv*p.y;tiled.x+=mod(floor(tiled.y),2.0)*.5;lookup=fract(tiled);
  }else{
   float sector=6.283185/p.y,angle=abs(mod(atan(q.y,q.x),sector)-sector*.5);
   lookup=.5+length(q)*vec2(cos(angle),sin(angle));
  }
  vec4 sampled=texture2D(map,lookup);
  sampled.a*=step(0.0,lookup.x)*step(lookup.x,1.0)*step(0.0,lookup.y)*step(lookup.y,1.0);
  c=mix(c,sampled,a);
 }else if(t==54){
  vec2 q=abs(fract(baseUv*p.y)-.5);
  float line=1.0-smoothstep(.025,.065,min(q.x,q.y));
  outColor=mix(c.rgb,ink,line);
 }else if(t==55){
  float line=1.0-smoothstep(.045,.12,abs(fract(length(baseUv-.5)*p.y)-.5));
  outColor=mix(c.rgb,ink,line);
 }else if(t==56){
  vec2 q=baseUv-.5;
  float ray=pow(.5+.5*cos(atan(q.y,q.x)*p.y),5.0)*exp(-length(q)*2.0);
  outColor=c.rgb+ink*ray;
 }else if(t==57){
  vec2 q=baseUv*p.y; q.x*=1.1547005;
  vec2 h1=mod(q,vec2(2.0,1.0))-.5,h2=mod(q-vec2(1.0,.5),vec2(2.0,1.0))-.5;
  vec2 h=dot(h1,h1)<dot(h2,h2)?h1:h2;
  float d=max(abs(h.x)*.8660254+abs(h.y)*.5,abs(h.y));
  float line=smoothstep(.38,.44,d);
  outColor=mix(c.rgb,ink,line);
 }else if(t==58){
  vec2 q=baseUv*p.y,cell=floor(q);float nearest=10.0;
  for(int xx=-1;xx<=1;xx++)for(int yy=-1;yy<=1;yy++){
   vec2 g=cell+vec2(float(xx),float(yy));
   vec2 site=fract(sin(vec2(dot(g,vec2(127.1,311.7)),dot(g,vec2(269.5,183.3))))*43758.5453);
   nearest=min(nearest,length(g+site-q));
  }
  outColor=mix(c.rgb*.35,ink,clamp(nearest,0.0,1.0));
 }else if(t==59){
  float fog=0.0,weight=.5;vec2 q=baseUv*p.y;
  for(int oct=0;oct<3;oct++){
   vec2 g=floor(q),f=fract(q);f=f*f*(3.0-2.0*f);
   float n00=fract(sin(dot(g,vec2(127.1,311.7)))*43758.5453);
   float n10=fract(sin(dot(g+vec2(1.0,0.0),vec2(127.1,311.7)))*43758.5453);
   float n01=fract(sin(dot(g+vec2(0.0,1.0),vec2(127.1,311.7)))*43758.5453);
   float n11=fract(sin(dot(g+vec2(1.0),vec2(127.1,311.7)))*43758.5453);
   fog+=mix(mix(n00,n10,f.x),mix(n01,n11,f.x),f.y)*weight;q=q*2.03+vec2(7.1,3.8);weight*=.5;
  }
  outColor=mix(c.rgb,ink,fog);
 }else if(t==60){
  vec2 q=(baseUv-vec2(.32,.68))*vec2(1.0,1.65);
  float pool=exp(-dot(q,q)/max(.01,p.y*p.y));
  outColor=c.rgb*(.3+pool*.7)+ink*pool*.45;
 }else if(t==61){
  vec2 origin=vec2(.18,.8),d=(baseUv-origin)*p.y;vec3 rays=vec3(0.0);
  for(int k=1;k<=6;k++){
   vec3 sampleRGB=texture2D(map,baseUv-d*float(k)/6.0).rgb;
   rays+=max(vec3(0.0),sampleRGB-vec3(.55));
  }
  outColor=c.rgb+rays*ink*.4;
 }
 if(t<46||t>53)c.rgb=mix(c.rgb,outColor,a);
}
`;
