import type {TransitionDef} from './transitions';

/** Each entry owns a different reveal field; direction mirrors the reveal field, never the clip role. */
export const LIBRARY_TRANSITIONS:TransitionDef[]=[
 {id:'chevron-sweep',name:'Chevron Sweep',category:'Geometric',description:'A pointed curtain advances across the cut',shader:39},
 {id:'zigzag-curtain',name:'Zigzag Curtain',category:'Geometric',description:'A triangular serrated edge crosses the frame',shader:40},
 {id:'sine-curtain',name:'Sine Curtain',category:'Organic',description:'A curved wave front reveals the incoming clip',shader:41},
 {id:'sawtooth-cut',name:'Sawtooth Cut',category:'Geometric',description:'Repeated ramp teeth rake across the edit',shader:42},
 {id:'staircase-reveal',name:'Staircase Reveal',category:'Geometric',description:'Stepped terraces advance diagonally',shader:43},
 {id:'venetian-fan',name:'Venetian Fan',category:'Pattern',description:'Offset horizontal slats open in sequence',shader:44},
 {id:'checker-unfold',name:'Checker Unfold',category:'Pattern',description:'Alternating square cells unfold from their centers',shader:45},
 {id:'diamond-tiles',name:'Diamond Tiles',category:'Pattern',description:'A grid of expanding diamond apertures',shader:46},
 {id:'hex-bloom',name:'Hex Bloom',category:'Pattern',description:'Staggered hexagonal cells bloom across the cut',shader:47},
 {id:'triangle-tessellation',name:'Triangle Tessellation',category:'Pattern',description:'Alternating triangular facets fill the frame',shader:48},
 {id:'brick-sweep',name:'Brick Sweep',category:'Pattern',description:'Staggered brick rows reveal at offset times',shader:49},
 {id:'woven-reveal',name:'Woven Reveal',category:'Pattern',description:'Interlaced horizontal and vertical ribbons open',shader:50},
 {id:'spiral-unwind',name:'Spiral Unwind',category:'Geometric',description:'A wound spiral ribbon rolls through the image',shader:51},
 {id:'star-aperture',name:'Star Aperture',category:'Geometric',description:'A pointed star aperture grows from the center',shader:52},
 {id:'heart-aperture',name:'Heart Aperture',category:'Geometric',description:'A heart-shaped aperture expands through the cut',shader:53},
 {id:'squircle-aperture',name:'Squircle Aperture',category:'Geometric',description:'A rounded rectangular aperture expands outward',shader:54},
 {id:'cross-aperture',name:'Cross Aperture',category:'Geometric',description:'Intersecting bars grow into a cross-shaped reveal',shader:55},
 {id:'corner-fan',name:'Corner Fan',category:'Geometric',description:'An angular fan opens from the lower corner',shader:56},
 {id:'double-fan',name:'Double Fan',category:'Geometric',description:'Opposed angular fans meet across the frame',shader:57},
 {id:'pinwheel-blades',name:'Pinwheel Blades',category:'Geometric',description:'Curved radial blades sweep around the center',shader:58},
 {id:'ring-cascade',name:'Ring Cascade',category:'Pattern',description:'Concentric annular bands fill in succession',shader:59},
 {id:'sunburst-reveal',name:'Sunburst Reveal',category:'Geometric',description:'Alternating radial rays extend from the center',shader:60},
 {id:'voronoi-reveal',name:'Voronoi Reveal',category:'Organic',description:'Seeded irregular polygon cells open in sequence',shader:61},
 {id:'bubble-bloom',name:'Bubble Bloom',category:'Organic',description:'Offset circular bubbles expand and merge',shader:62},
 {id:'shard-sweep',name:'Shard Sweep',category:'Geometric',description:'Jagged diagonal shards advance at different speeds',shader:63},
 {id:'scanline-cascade',name:'Scanline Cascade',category:'Pattern',description:'Fine rows reveal with deterministic stagger',shader:64},
 {id:'rain-columns',name:'Rain Columns',category:'Pattern',description:'Vertical streams fall at seeded offsets',shader:65},
 {id:'ink-contour',name:'Ink Contour',category:'Organic',description:'A flowing multiscale contour floods the image',shader:66},
 {id:'topographic-reveal',name:'Topographic Reveal',category:'Organic',description:'Nested warped elevation bands fill the image',shader:67},
 {id:'interference-reveal',name:'Interference Reveal',category:'Organic',description:'Crossing wave interference exposes a cellular field',shader:68},
 {id:'diagonal-lattice',name:'Diagonal Lattice',category:'Pattern',description:'Crossed diagonal strips expand into a lattice',shader:69},
 {id:'ordered-dither-cut',name:'Ordered Dither Cut',category:'Pattern',description:'An ordered threshold matrix resolves the cut',shader:70},
 {id:'jigsaw-reveal',name:'Jigsaw Reveal',category:'Pattern',description:'Interlocking wavy tile edges grow into place',shader:71},
];

/**
 * Appended only to the transition chain. One source-independent field is shared
 * by both roles: their masks sum to one, including exact undistorted endpoints.
 * Fields are deterministic in UV/progress, never wall-clock or per-source noise.
 */
export const LIBRARY_TRANSITION_SHADER=`
else if(tt>=39&&tt<=71){
 vec2 q=transitionUV,d=q-vec2(.5);
 float k=clamp(amp,0.0,2.0),f=0.0;
 float a=atan(d.y,d.x),r=length(d);
 if(tt==39){
  f=(q.x+abs(q.y-.5)*(.4+k*.5))/(1.2+k*.25);
 }else if(tt==40){
  f=(q.x+abs(fract(q.y*(3.0+k*3.0))*2.0-1.0)*.3)/1.3;
 }else if(tt==41){
  f=(q.x+.18*sin(q.y*(7.0+k*5.0))+.18)/1.36;
 }else if(tt==42){
  f=(q.x+fract(q.y*(4.0+k*3.0))*.45)/1.45;
 }else if(tt==43){
  float steps=3.0+floor(k*4.0);
  f=(q.x+floor(q.y*steps)/steps*.8)/1.8;
 }else if(tt==44){
  vec2 g=q*vec2(1.0,5.0+floor(k*4.0));
  f=fract(g.y)*.7+q.x*.3;
 }else if(tt==45){
  vec2 g=q*(4.0+floor(k*3.0)),cell=floor(g),p=abs(fract(g)-.5)*2.0;
  f=max(p.x,p.y)*.72+mod(cell.x+cell.y,2.0)*.28;
 }else if(tt==46){
  vec2 p=abs(fract(q*(3.0+k*3.0))-.5);
  f=p.x+p.y;
 }else if(tt==47){
  vec2 g=q*vec2(6.0+k*3.0,4.0+k*2.0);
  g.x+=mod(floor(g.y),2.0)*.5;
  vec2 p=abs(fract(g)-.5);
  f=max(p.x*.866+p.y*.5,p.y)*1.46;
 }else if(tt==48){
  vec2 g=q*(4.0+k*3.0),p=fract(g);
  float side=mod(floor(g.x)+floor(g.y),2.0);
  f=mix((p.x+p.y)*.5,(1.0-p.x+p.y)*.5,side);
 }else if(tt==49){
  vec2 g=q*vec2(4.0+k*2.0,5.0+k*2.0);
  g.x+=mod(floor(g.y),2.0)*.5;
  f=fract(g.x)*.55+q.y*.45;
 }else if(tt==50){
  vec2 g=q*(4.0+k*3.0),p=fract(g);
  f=mix(p.x,p.y,mod(floor(g.x)+floor(g.y),2.0))*.8+q.x*.2;
 }else if(tt==51){
  f=fract(a/6.283185+r*(2.0+k*2.0));
 }else if(tt==52){
  f=r/(.42+.18*cos(a*(5.0+floor(k*2.0))))*.65;
 }else if(tt==53){
  vec2 h=vec2(d.x,d.y+.08);
  float angle=atan(h.y,h.x),s=sin(angle);
  float heart=(2.0-2.0*s+s*sqrt(abs(cos(angle)))/(s+1.4))*.17;
  f=length(h)/max(.015,heart)*(.52+k*.06);
 }else if(tt==54){
  float n=2.5+k*2.5;
  f=pow(pow(abs(d.x)*2.0,n)+pow(abs(d.y)*2.0,n),1.0/n)*.88;
 }else if(tt==55){
  vec2 p=abs(d)*2.0;
  f=min(max(p.x,p.y*(2.0+k)),max(p.y,p.x*(2.0+k)))*.8;
 }else if(tt==56){
  f=atan(q.y,max(.0001,q.x))/(1.570796)*( .75+.12*k)+q.x*.08;
 }else if(tt==57){
  vec2 p=abs(d);
  f=atan(p.y,max(.0001,p.x))/1.570796*.75+r*(.15+k*.08);
 }else if(tt==58){
  f=fract(a/6.283185*(3.0+floor(k*2.0))+r*r*(1.0+k));
 }else if(tt==59){
  float rings=3.0+k*3.0;
  f=fract(r*rings)*.75+r*.25;
 }else if(tt==60){
  float ray=step(.0,sin(a*(8.0+floor(k*4.0))));
  f=r*.95+ray*.3;
 }else if(tt==61){
  vec2 g=q*(4.0+k*2.0),cell=floor(g),p=fract(g);
  float nearest=10.0,seed=0.0;
  for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){
   vec2 o=vec2(float(x),float(y)),id=cell+o;
   vec2 h=fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3))))*43758.5453);
   float dist=length(o+.15+h*.7-p);
   if(dist<nearest){nearest=dist;seed=h.x;}
  }}
  f=seed*.65+nearest*.35;
 }else if(tt==62){
  vec2 g=q*(4.0+k*2.0);g.x+=sin(floor(g.y)*2.7)*.35;
  vec2 p=fract(g)-.5;
  f=length(p)*1.3+fract(sin(floor(g.y)*13.7)*437.5)*.12;
 }else if(tt==63){
  vec2 g=vec2(q.x+q.y*.6,q.y)*(5.0+k*3.0);
  f=(fract(g.x)*.7+fract(g.y)*.3)*.7+q.x*.3;
 }else if(tt==64){
  float row=floor(q.y*(24.0+k*16.0));
  f=q.x*.65+fract(sin(row*91.7)*43758.5)*.35;
 }else if(tt==65){
  float column=floor(q.x*(9.0+k*9.0));
  f=q.y*.6+fract(sin(column*37.3)*9173.1)*.4;
 }else if(tt==66){
  f=(q.x+.14*sin(q.y*(9.0+k*4.0))+.08*sin(q.y*27.0+q.x*8.0)+.22)/1.44;
 }else if(tt==67){
  float height=r+.08*sin(a*5.0+q.x*(8.0+k*6.0));
  f=fract(height*(4.0+k*3.0))*.7+clamp(height,0.0,1.0)*.3;
 }else if(tt==68){
  f=.5+.25*sin(q.x*(18.0+k*8.0)+sin(q.y*11.0))+.25*cos(q.y*(14.0+k*7.0)-q.x*4.0);
 }else if(tt==69){
  vec2 p=abs(fract(vec2(q.x+q.y,q.x-q.y)*(4.0+k*3.0))-.5)*2.0;
  f=min(p.x,p.y);
 }else if(tt==70){
  vec2 g=floor(q*(24.0+floor(k*16.0)));
  vec2 b=mod(g,2.0),h=mod(floor(g/2.0),2.0);
  float low=2.0*b.x+3.0*b.y-4.0*b.x*b.y;
  float high=2.0*h.x+3.0*h.y-4.0*h.x*h.y;
  f=(low*4.0+high+.5)/16.0;
 }else if(tt==71){
  vec2 g=q*(4.0+k*2.0);
  vec2 p=fract(g+vec2(sin(g.y*6.283185),sin(g.x*6.283185))*.12);
  f=max(abs(p.x-.5),abs(p.y-.5))*1.8+q.y*.1;
 }
 float progress=pow(pr,.65+.4*k);
 float reveal=1.0-smoothstep(progress-.004,progress+.004,clamp(f,.005,.995));
 if(pr<=0.0)reveal=0.0;
 if(pr>=1.0)reveal=1.0;
 c.a*=role>.5?reveal:1.0-reveal;
}
`;
