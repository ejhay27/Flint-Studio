import {CHANNELS,MATTE_TYPES,EXTRA_BLENDS,extraBlend,type ChannelMatte,type Displacement} from './advancedCompositing';
import * as THREE from 'three';
import { compileEffectStack } from './effects';
import {parseCube} from './cubeLut';
import {canFusePreviewPass} from './renderInvalidation';
import {CROSSFADE_PAIR_FRAG,canPairCrossfade} from './transitionCompositing';
import {FxProfiler,type FxPassProfile} from './fxProfiling';
import {FINISHING_FRAG,isFinishingShader} from './finishingEffects';
import {ENERGY_FRAG,isEnergyShader} from './energyEffects';
import {STYLIZATION_FRAG,isStylizationShader} from './stylizationEffects';
import {ADVANCED_BLUR_FRAG,isAdvancedBlurShader,blurTapCount} from './advancedBlurEffects';
import {SPATIAL_FRAG,isSpatialShader,canUseSpatialDepth} from './spatialEffects';
import {LIGHT_WRAP_FRAG,isBackdropWrap} from './compositingEffects';
import {TemporalHistory,temporalDimensions,isTemporalShader,TEMPORAL_FRAG,type TemporalTick} from './temporalEffects';
import {planTargetSize,targetBudget,type TargetNeeds} from './renderTargetBudget';
import {SpareResourcePool,targetKey,targetBytes} from './spareResourcePool';
import {normalizeDof,type DepthOfField} from './cinematic';

/**
 * Flint GPU compositor.
 *
 * One scene, one camera, many passes: every layer is rendered into its own
 * render target through the *existing* Three.js material (so shader effects,
 * lighting, extrusion and camera motion keep working), then composited with
 * its mask, track matte, corner pin, blend mode and opacity in screen space.
 * Adjustment layers run as full-screen effect passes over the accumulation
 * buffer, which is what makes "only the layers beneath me" correct.
 *
 * Canvas2D is still used for mask/matte rasterisation and pre-comp flattening,
 * but it never replaces the GPU path any more.
 */

export type Pt = { x: number; y: number };

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'difference'
  | 'add' | typeof EXTRA_BLENDS[number];

export const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'difference',
  'add',
  ...EXTRA_BLENDS,
];

export type MatteKind=ChannelMatte;
const MATTE_CODES=Object.fromEntries(MATTE_TYPES.map((k,i)=>[k,i])) as Record<MatteKind,number>;

export type MaskRef = { texture: THREE.Texture; invert?: boolean };

/**
 * Explicit mask/effect ordering. 'after' clips the finished effect result,
 * 'before' masks the source first so glowing/blurred effects can bleed past
 * the mask edge. The two paths produce genuinely different pixels.
 */
export type MaskOrder = 'before' | 'after';

/** Pre-baked effect stack uniforms (built by the caller from EFFECTS). */
export type EffectUniforms = {
  count: number;
  frame?: number;
  types: number[];
  params: THREE.Vector4[];
  colors: THREE.Vector3[];
  key: string;
  luts?: (string|undefined)[];
};

export type LayerPass = {
  id: string;
  crossfadePair?:string;
  objects: THREE.Object3D[];
  opacity?: number;
  blend?: BlendMode;
  mask?: MaskRef | null;
  matte?: { sourceId: string; type: MatteKind } | null;
  /** Composition-space corner pin (destination quad of the full frame). */
  pin?: { tl: Pt; tr: Pt; br: Pt; bl: Pt } | null;
  /** Effect stack applied to this layer's own pass (used for pre-comps). */
  effects?: EffectUniforms | null;
  maskOrder?: MaskOrder;
  /** Object transforms sampled at individual shutter times. */
  motionSamples?: {apply:()=>void;restore:()=>void}[];
  displacement?:Displacement;
  sourceOnly?:boolean;
};

/**
 * Several objects rendered in one pass: they share a depth buffer, so
 * occlusion, intersecting geometry and transparent ordering inside the group
 * are real spatial relationships rather than timeline order.
 */
export type GroupPass = {
  id: string;
  objects: THREE.Object3D[];
  children?: RenderItem[];
  effects?: EffectUniforms | null;
  opacity?: number;
  blend?: BlendMode;
  mask?: MaskRef | null;
  maskOrder?: MaskOrder;
};

export type AdjustmentPass = {
  id: string;
  effects: EffectUniforms | null;
  opacity?: number;
  mask?: MaskRef | null;
  blend?: BlendMode;
};

export type RenderItem =
  | ({ type: 'layer' } & LayerPass)
  | ({ type: 'group' } & GroupPass)
  | ({ type: 'adjustment' } & AdjustmentPass);

export type RenderOptions = {
  scene: THREE.Scene;
  camera: THREE.Camera;
  items: RenderItem[];
  width: number;
  height: number;
  background: string | null;
  /** Render into render targets only (no canvas blit); required for export. */
  offscreen?: boolean;
  profileEffects?:boolean;
  temporal?:TemporalTick;
  /** Composition buffer scale (1 = full resolution). */
  scale?: number;
  /** Optional camera lens blur; depth is sampled from each spatial pass. */
  dof?: DepthOfField&{blades?:number;anamorphic?:number};
  lensDistortion?:number;
  /** Editor helpers (null/camera axes) that stay visible in every pass. */
  always?: THREE.Object3D[];
};

export type CompositorStats = {
  mode: 'direct' | 'composite';
  passes: number;
  fusedPreviewPasses:number;
  matteSourceReuses:number;
  temporalSlots:number;
  temporalBytes:number;
  temporalBypasses:number;
  spatialPasses:number;
  spatialBypasses:number;
  targets: number;
  textureBytes: number;
  targetBudgetBytes:number;
  targetTotalBytes:number;
  targetScale:number;
  spareTargets:number;
  spareTextureBytes:number;
  targetAllocations:number;
  targetReuses:number;
  targetEvictions:number;
  layers: number;
  adjustments: number;
  maskTextures: number;
  frameMs: number;
  fxProfile:FxPassProfile[];
  crossfadePairs:number;
  crossfadeFallbacks:number;
  shaderErrors: string[];
  maxTextureSize: number;
  floatTargets: boolean;
  groups: number;
  maskBeforeEffects: number;
};

/* ------------------------------------------------------------------ math */

/** Solve the 3x3 homography that maps the unit square to a quad (Sutherland). */
export function squareToQuad(q: [Pt, Pt, Pt, Pt]): number[] {
  const [p0, p1, p2, p3] = q;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
    return [p1.x - p0.x, p2.x - p1.x, p0.x, p1.y - p0.y, p2.y - p1.y, p0.y, 0, 0, 1];
  }
  const dx1 = p1.x - p2.x,
    dx2 = p3.x - p2.x,
    dy1 = p1.y - p2.y,
    dy2 = p3.y - p2.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
    1,
  ];
}

/** Invert a row-major 3x3 matrix (returns identity when singular). */
export function invert3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!isFinite(det) || Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const id = 1 / det;
  return [
    A * id,
    -(b * i - c * h) * id,
    (b * f - c * e) * id,
    B * id,
    (a * i - c * g) * id,
    -(a * f - c * d) * id,
    C * id,
    -(a * h - b * g) * id,
    (a * e - b * d) * id,
  ];
}

/**
 * Destination-screen UV -> source UV matrix for a corner pin.
 * Pin points are composition pixels; the returned mat3 is GL column-major ready.
 */
export function pinMatrix(pin: { tl: Pt; tr: Pt; br: Pt; bl: Pt }, width: number, height: number): number[] | null {
  const nx = (p: Pt) => ({ x: p.x / Math.max(1, width), y: 1 - p.y / Math.max(1, height) });
  // unit square corner (0,0) is bottom-left in UV space
  const quad: [Pt, Pt, Pt, Pt] = [nx(pin.bl), nx(pin.br), nx(pin.tr), nx(pin.tl)];
  const spanX = Math.max(...quad.map(p => p.x)) - Math.min(...quad.map(p => p.x));
  const spanY = Math.max(...quad.map(p => p.y)) - Math.min(...quad.map(p => p.y));
  if (!(spanX > 1e-5) || !(spanY > 1e-5)) return null;
  const fwd = squareToQuad(quad);
  return invert3(fwd);
}

/** Column-major mat3 for a GLSL uniform. */
export function matrixToGL(m: number[]): number[] {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const linearToSRGBBytes = Uint8Array.from({ length: 256 }, (_, byte) => {
  const v = byte / 255;
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
});

/** CPU mirror of the shader blend, used by the render regression tests. */
export function blendPixel(
  dst: [number, number, number, number],
  src: [number, number, number, number],
  mode: BlendMode,
): [number, number, number, number] {
  const b = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const d = dst[i],
      s = src[i];
    switch (mode) {
      case 'multiply':
        b[i] = d * s;
        break;
      case 'screen':
        b[i] = 1 - (1 - d) * (1 - s);
        break;
      case 'overlay':
        b[i] = d <= 0.5 ? 2 * d * s : 1 - 2 * (1 - d) * (1 - s);
        break;
      case 'darken':
        b[i] = Math.min(d, s);
        break;
      case 'lighten':
        b[i] = Math.max(d, s);
        break;
      case 'difference':
        b[i] = Math.abs(d - s);
        break;
      case 'add':
        b[i] = Math.min(1, d + s);
        break;
      default:
        b[i] = extraBlend(d,s,mode);
    }
  }
  const as = clamp01(src[3]),
    ad = clamp01(dst[3]);
  const ao = as + ad * (1 - as);
  const out: [number, number, number, number] = [0, 0, 0, ao];
  for (let i = 0; i < 3; i++) {
    const co = as * (1 - ad) * src[i] + as * ad * b[i] + (1 - as) * ad * dst[i];
    out[i] = ao > 1e-4 ? clamp01(co / ao) : 0;
  }
  return out;
}

export function luminance(rgb: [number, number, number]): number {
  return clamp01(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
}

/* --------------------------------------------------------------- shaders */

const QUAD_VERT = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const COMMON_BLEND = `
vec4 flintBlend(vec4 d, vec4 s, int mode){
  vec3 b = s.rgb;
  if(mode==1) b = d.rgb * s.rgb;
  else if(mode==2) b = 1.0 - (1.0 - d.rgb) * (1.0 - s.rgb);
  else if(mode==3) b = mix(2.0*d.rgb*s.rgb, 1.0 - 2.0*(1.0-d.rgb)*(1.0-s.rgb), step(0.5, d.rgb));
  else if(mode==4) b = min(d.rgb, s.rgb);
  else if(mode==5) b = max(d.rgb, s.rgb);
  else if(mode==6) b = abs(d.rgb - s.rgb);
  else if(mode==7) b = min(d.rgb + s.rgb, vec3(1.0));
  else if(mode==8) b=mix(2.*d.rgb*s.rgb,1.-2.*(1.-d.rgb)*(1.-s.rgb),step(.5,s.rgb));
  else if(mode==9){vec3 dd=clamp(d.rgb,0.,1.);vec3 g=mix(((16.*dd-12.)*dd+4.)*dd,sqrt(dd),step(.25,dd));b=mix(dd-(1.-2.*s.rgb)*dd*(1.-dd),dd+(2.*s.rgb-1.)*(g-dd),step(.5,s.rgb));}
  else if(mode==10)b=mix(min(vec3(1.),d.rgb/max(vec3(.00001),1.-s.rgb)),vec3(0.),step(d.rgb,vec3(0.)));
  else if(mode==11)b=mix(1.-min(vec3(1.),(1.-d.rgb)/max(vec3(.00001),s.rgb)),vec3(1.),step(vec3(1.),d.rgb));
  else if(mode==12)b=d.rgb+s.rgb-2.*d.rgb*s.rgb;
  else if(mode==13)b=max(vec3(0.),d.rgb-s.rgb);
  else if(mode==14)b=mix(min(vec3(1.),d.rgb/max(vec3(.00001),s.rgb)),vec3(1.),step(s.rgb,vec3(0.)));
  else if(mode==15)b=max(vec3(0.),d.rgb+s.rgb-1.);
  float as = clamp(s.a, 0.0, 1.0);
  float ad = clamp(d.a, 0.0, 1.0);
  float ao = as + ad * (1.0 - as);
  vec3 co = as*(1.0-ad)*s.rgb + as*ad*b + (1.0-as)*ad*d.rgb;
  return vec4(ao > 0.0001 ? co/ao : vec3(0.0), ao);
}
`;

export const COMPOSITE_FRAG = `
varying vec2 vUv;
uniform sampler2D tLayer;
uniform sampler2D tDst;
uniform sampler2D tMask;
uniform sampler2D tMatte;
uniform int uHasMask;
uniform int uMaskInvert;
uniform int uHasMatte;
uniform int uMatteType;
uniform int uHasPin;
uniform mat3 uPinInv;
uniform float uOpacity;
uniform int uBlend;
uniform int uUseDst;
uniform int uPremultiplied;
uniform int uAdjustment;
${COMMON_BLEND}
void main(){
  vec2 suv = vUv;
  if(uHasPin==1){
    vec3 p = uPinInv * vec3(vUv, 1.0);
    suv = p.xy / max(0.00001, p.z);
    if(suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0){
      gl_FragColor = uUseDst==1 ? texture2D(tDst, vUv) : vec4(0.0); return;
    }
  }
  vec4 src = texture2D(tLayer, suv);
  if(uPremultiplied==1) src.rgb = src.a > 0.00001 ? src.rgb / src.a : vec3(0.0);
  float m = 1.0;
  if(uHasMask==1){
    float a = texture2D(tMask, vUv).a;
    m *= (uMaskInvert==1) ? (1.0 - a) : a;
  }
  if(uHasMatte==1){
    vec4 mc = texture2D(tMatte, vUv);
    float lv = dot(mc.rgb, vec3(.2126,.7152,.0722));
    float v = uMatteType<2 ? mc.a : uMatteType<4 ? lv : uMatteType<6 ? mc.r : uMatteType<8 ? mc.g : mc.b;
    m *= mod(float(uMatteType),2.)<.5 ? v : (1.-v);
  }
  float coverage = clamp(m, 0.0, 1.0) * uOpacity;
  if(uAdjustment==1 && uUseDst==1 && uBlend==0){
    vec4 dst = texture2D(tDst, vUv);
    float alpha = mix(dst.a, src.a, coverage);
    vec3 rgb = mix(dst.rgb * dst.a, src.rgb * src.a, coverage);
    gl_FragColor = vec4(alpha > 0.00001 ? rgb / alpha : vec3(0.0), alpha);
    return;
  }
  src.a *= coverage;
  if(uUseDst==0){ gl_FragColor = src; return; }
  gl_FragColor = flintBlend(texture2D(tDst, vUv), src, uBlend);
}
`;

export const BLIT_FRAG = `
varying vec2 vUv;
uniform sampler2D tSrc;
void main(){
  gl_FragColor = texture2D(tSrc, vUv);
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}
`;

export const EFFECT_PASS_FRAG = `
varying vec2 vUv;
uniform sampler2D tInput;
#define map tInput
${compileEffectStack()}
void main(){
  vec4 src = texture2D(tInput, vUv);
  gl_FragColor = flintApply(src, vUv);
}
`;

const DOF_FRAG=`
varying vec2 vUv;
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform vec4 uLens;
uniform vec2 uClip;
uniform vec2 uAperture;
float viewDepth(vec2 uv){
 float z=texture2D(tDepth,uv).r;
 return uClip.x*uClip.y/max(.00001,uClip.y-(uClip.y-uClip.x)*z);
}
float coc(vec2 uv){return clamp(abs(viewDepth(uv)-uLens.x)/uLens.y,0.0,1.0)*uLens.z;}
void main(){
 vec4 center=texture2D(tInput,vUv);
 float radius=center.a>.02?coc(vUv):uLens.z;
 if(radius<.35){gl_FragColor=center;return;}
 vec4 sum=vec4(center.rgb*center.a,center.a);float weights=1.0;
 for(int i=0;i<16;i++){
  float fi=float(i);
  float angle=fi*2.39996323;
  float dist=sqrt((fi+.5)/16.0)*radius;
  float n=max(3.0,uAperture.x),sector=6.2831853/n,polygon=cos(3.14159265/n)/max(.1,cos(mod(angle+sector*.5,sector)-sector*.5));
  vec2 uv=clamp(vUv+vec2(cos(angle)*uAperture.y,sin(angle))*dist*polygon*uTexel,vec2(0.0),vec2(1.0));
  vec4 q=texture2D(tInput,uv);
  float allowed=q.a<.02?1.0:smoothstep(dist-.75,dist+.75,coc(uv));
  sum+=vec4(q.rgb*q.a,q.a)*allowed;weights+=allowed;
 }
 sum/=weights;
 gl_FragColor=vec4(sum.rgb/max(.00001,sum.a),sum.a);
}
`;
/* ------------------------------------------------------------- resources */

type Target = { rt: THREE.WebGLRenderTarget; w: number; h: number; depth:boolean; sampleDepth:boolean };

const stackReady = (fx: EffectUniforms | null | undefined) => !!(fx && fx.count > 0);

export class FlintCompositor {
  private renderer: THREE.WebGLRenderer;
  private a: Target | null = null;
  private b: Target | null = null;
  private layerRT: Target | null = null;
  private motionRT: Target | null = null;
  private motionMat: THREE.ShaderMaterial;
  private temporalMat:THREE.ShaderMaterial;
  private lightWrapMat:THREE.ShaderMaterial;
  private spatialMat:THREE.ShaderMaterial;
  private advancedBlurMat:THREE.ShaderMaterial;
  private stylizationMat:THREE.ShaderMaterial;
  private energyMat:THREE.ShaderMaterial;
  private finishingMat:THREE.ShaderMaterial;
  private history:TemporalHistory<Target>;
  private matteRT: Target | null = null;
  private fxRT: Target | null = null;
  private tmpRT: Target | null = null;
  private lastResult: Target | null = null;
  private nestedTargets: [Target,Target][] = [];
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private compMat: THREE.ShaderMaterial;
  private crossfadeMat:THREE.ShaderMaterial;
  private blitMat: THREE.ShaderMaterial;
  private dofMat:THREE.ShaderMaterial;
  private lensMat:THREE.ShaderMaterial;
  private displacementMat:THREE.ShaderMaterial;
  private effectMats = new Map<string, THREE.ShaderMaterial>();
  private failedShaders=new WeakMap<THREE.Material,string>();
  private lutCache = new Map<string,{texture:THREE.DataTexture;size:number;min:THREE.Vector3;max:THREE.Vector3}>();
  private linear = true;
  private floatTargets = false;
  private maxTextureSize = 2048;
  private directFrames=0;
  private targetPool:SpareResourcePool<Target>;
  private mobile:boolean;
  private fxProfiler=new FxProfiler();

  stats: CompositorStats = {
    mode: 'direct',
    passes: 0,
    fusedPreviewPasses:0,matteSourceReuses:0,temporalSlots:0,temporalBytes:0,temporalBypasses:0,spatialPasses:0,spatialBypasses:0,
    targets: 0,
    textureBytes: 0,targetBudgetBytes:0,targetTotalBytes:0,targetScale:1,
    spareTargets:0,spareTextureBytes:0,targetAllocations:0,targetReuses:0,targetEvictions:0,
    layers: 0,
    adjustments: 0,
    maskTextures: 0,
    frameMs: 0,fxProfile:[],crossfadePairs:0,crossfadeFallbacks:0,
    shaderErrors: [],
    maxTextureSize: 2048,
    floatTargets: false,
    groups: 0,
    maskBeforeEffects: 0,
  };

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const mobile=typeof location!=='undefined'&&location.origin==='https://appassets.androidplatform.net'||typeof navigator!=='undefined'&&/Android|iPhone|iPad/i.test(navigator.userAgent);this.mobile=mobile;
    this.targetPool=new SpareResourcePool<Target>((mobile?16:32)*1024*1024,8,t=>this.disposeTarget(t));
    this.history=new TemporalHistory<Target>((mobile?16:32)*1024*1024,(w,h)=>this.makeTarget(w,h,false),t=>this.disposeTarget(t));
    this.temporalMat=new THREE.ShaderMaterial({uniforms:{tCurrent:{value:null},tPrevious:{value:null},uMode:{value:86},uParams:{value:new THREE.Vector2()},uHistory:{value:false}},vertexShader:QUAD_VERT,fragmentShader:TEMPORAL_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.lightWrapMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},tBackdrop:{value:null},uParams:{value:new THREE.Vector4()}},vertexShader:QUAD_VERT,fragmentShader:LIGHT_WRAP_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.spatialMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},tDepth:{value:null},uParams:{value:new THREE.Vector4()},uColor:{value:new THREE.Vector3()},uClip:{value:new THREE.Vector2()},uPerspective:{value:true},uMode:{value:108}},vertexShader:QUAD_VERT,fragmentShader:SPATIAL_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.advancedBlurMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},uParams:{value:new THREE.Vector4()},uAspect:{value:1},uMode:{value:115},uTaps:{value:24}},vertexShader:QUAD_VERT,fragmentShader:ADVANCED_BLUR_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.stylizationMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},uParams:{value:new THREE.Vector4()},uColor:{value:new THREE.Vector3()},uAspect:{value:1},uTime:{value:0},uMode:{value:123}},vertexShader:QUAD_VERT,fragmentShader:STYLIZATION_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.energyMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},uParams:{value:new THREE.Vector4()},uColor:{value:new THREE.Vector3()},uAspect:{value:1},uTime:{value:0},uMode:{value:133}},vertexShader:QUAD_VERT,fragmentShader:ENERGY_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.finishingMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},uParams:{value:new THREE.Vector4()},uColor:{value:new THREE.Vector3()},uAspect:{value:1},uMode:{value:143}},vertexShader:QUAD_VERT,fragmentShader:FINISHING_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    const anyRenderer = renderer as unknown as {
      getContext?: () => WebGLRenderingContext | null;
      capabilities?: { isWebGL2?: boolean };
    };
    const gl = typeof anyRenderer.getContext === 'function' ? anyRenderer.getContext() : null;
    this.maxTextureSize = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048 : 2048;
    this.floatTargets = !!(
      gl &&
      anyRenderer.capabilities?.isWebGL2 &&
      typeof gl.getExtension === 'function' &&
      gl.getExtension('EXT_color_buffer_float')
    );
    this.linear = true;

    this.crossfadeMat=new THREE.ShaderMaterial({uniforms:{tFirst:{value:null},tSecond:{value:null},tDst:{value:null}},vertexShader:QUAD_VERT,fragmentShader:CROSSFADE_PAIR_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tLayer: { value: null },
        tDst: { value: null },
        tMask: { value: null },
        tMatte: { value: null },
        uHasMask: { value: 0 },
        uMaskInvert: { value: 0 },
        uHasMatte: { value: 0 },
        uMatteType: { value: 0 },
        uHasPin: { value: 0 },
        uPinInv: { value: new THREE.Matrix3() },
        uOpacity: { value: 1 },
        uBlend: { value: 0 },
        uUseDst: { value: 0 },
        uPremultiplied: { value: 0 },
        uAdjustment: { value: 0 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: COMPOSITE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null } },
      vertexShader: QUAD_VERT,
      fragmentShader: BLIT_FRAG,
      premultipliedAlpha: renderer.getContext().getContextAttributes?.()?.premultipliedAlpha ?? true,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    this.motionMat=new THREE.ShaderMaterial({uniforms:{tSrc:{value:null},uWeight:{value:1}},vertexShader:QUAD_VERT,fragmentShader:'varying vec2 vUv; uniform sampler2D tSrc; uniform float uWeight; void main(){gl_FragColor=texture2D(tSrc,vUv)*uWeight;}',transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendEquationAlpha:THREE.AddEquation,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor});
    const geo = new THREE.PlaneGeometry(2, 2);
    this.dofMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},tDepth:{value:null},uTexel:{value:new THREE.Vector2()},uLens:{value:new THREE.Vector4()},uClip:{value:new THREE.Vector2(.1,50000)},uAperture:{value:new THREE.Vector2(12,1)}},vertexShader:QUAD_VERT,fragmentShader:DOF_FRAG,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.lensMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},uDistortion:{value:0},uAspect:{value:1}},vertexShader:QUAD_VERT,fragmentShader:'varying vec2 vUv; uniform sampler2D tInput; uniform float uDistortion; uniform float uAspect; void main(){vec2 p=(vUv-.5)*2.; p.x*=uAspect; float r=dot(p,p)/max(1.,uAspect*uAspect); p*=1.+uDistortion*r; p.x/=uAspect; vec2 uv=p*.5+.5; if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))gl_FragColor=vec4(0.);else gl_FragColor=texture2D(tInput,uv);}',depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.displacementMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},tMap:{value:null},uAmount:{value:new THREE.Vector2()},uChannels:{value:new THREE.Vector2()},uEdge:{value:0}},vertexShader:QUAD_VERT,fragmentShader:`varying vec2 vUv;uniform sampler2D tInput;uniform sampler2D tMap;uniform vec2 uAmount;uniform vec2 uChannels;uniform int uEdge;
float channel(vec4 c,float k){vec3 rgb=c.a>.00001?c.rgb/c.a:vec3(.5);float v=k<.5?dot(rgb,vec3(.2126,.7152,.0722)):k<1.5?rgb.r:k<2.5?rgb.g:k<3.5?rgb.b:c.a;return k>3.5?v:mix(.5,v,c.a);}
void main(){vec4 m=texture2D(tMap,vUv);vec2 p=vUv+(vec2(channel(m,uChannels.x),channel(m,uChannels.y))-.5)*2.*uAmount;if(uEdge==2)p=fract(p);if(uEdge==0&&(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))){gl_FragColor=vec4(0.);return;}gl_FragColor=texture2D(tInput,clamp(p,vec2(0.),vec2(1.)));}`,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    this.quad = new THREE.Mesh(geo, this.blitMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.stats.maxTextureSize = this.maxTextureSize;
    this.stats.floatTargets = this.floatTargets;
  }

  get backend() {
    const caps = (this.renderer as unknown as { capabilities?: { isWebGL2?: boolean } }).capabilities;
    return `WebGL${caps?.isWebGL2 ? '2' : '1'}`;
  }

  private makeTarget(w: number, h: number, depth: boolean, sampleDepth=false): Target {
    return this.targetPool.acquire(targetKey(w,h,depth,sampleDepth),()=>{
    const type = this.linear ? THREE.UnsignedByteType : THREE.UnsignedByteType;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type,
      depthBuffer: depth,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    if(sampleDepth){rt.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);rt.depthTexture.minFilter=rt.depthTexture.magFilter=THREE.NearestFilter;}
    rt.texture.wrapS = THREE.ClampToEdgeWrapping;
    rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    return { rt, w, h,depth,sampleDepth };
    });
  }

  private disposeTarget(t: Target | null) {
    if (t) {t.rt.depthTexture?.dispose();t.rt.dispose();}
  }

  private retireTarget(t:Target|null){if(t)this.targetPool.retire(targetKey(t.w,t.h,t.depth,t.sampleDepth),t,targetBytes(t.w,t.h,t.depth))}
  private updateTargetStats(){
    const active=[this.a,this.b,this.layerRT,this.matteRT,this.fxRT,this.tmpRT,this.motionRT,...this.nestedTargets.flat()].filter((t):t is Target=>t!==null);
    this.stats.targets=active.length;this.stats.textureBytes=active.reduce((n,t)=>n+targetBytes(t.w,t.h,t.depth),0);
    this.stats.spareTargets=this.targetPool.size;this.stats.spareTextureBytes=this.targetPool.bytes;
    this.stats.temporalSlots=this.history.size;this.stats.temporalBytes=this.history.bytes;this.stats.targetTotalBytes=this.stats.textureBytes+this.stats.spareTextureBytes+this.stats.temporalBytes;this.stats.targetAllocations=this.targetPool.allocations;this.stats.targetReuses=this.targetPool.reuses;this.stats.targetEvictions=this.targetPool.evictions;
  }
  private ensureSize(tw:number,th:number,sampleDepth:boolean,needs:TargetNeeds) {
    const same=(t:Target|null)=>t&&t.w===tw&&t.h===th;
    // Retire absent optional buffers immediately, rather than reserving them for every project.
    if(!needs.matte&&this.matteRT){this.disposeTarget(this.matteRT);this.matteRT=null}
    if(!needs.effects&&this.fxRT){this.disposeTarget(this.fxRT);this.fxRT=null}
    if(!needs.motion&&this.motionRT){this.disposeTarget(this.motionRT);this.motionRT=null}
    if(!same(this.a)||!same(this.b)){
      this.retireTarget(this.a);this.retireTarget(this.b);this.a=this.b=null;
      this.a=this.makeTarget(tw,th,false);this.b=this.makeTarget(tw,th,false);
    }
    if(!same(this.layerRT)||this.layerRT!.sampleDepth!==sampleDepth){
      this.retireTarget(this.layerRT);this.layerRT=null;this.layerRT=this.makeTarget(tw,th,true,sampleDepth);
    }
    if(needs.matte&&!same(this.matteRT)){this.retireTarget(this.matteRT);this.matteRT=null;this.matteRT=this.makeTarget(tw,th,true)}
    if(needs.effects&&!same(this.fxRT)){this.retireTarget(this.fxRT);this.fxRT=null;this.fxRT=this.makeTarget(tw,th,false)}
    if(!same(this.tmpRT)){this.retireTarget(this.tmpRT);this.tmpRT=null;this.tmpRT=this.makeTarget(tw,th,false)}
    if(this.motionRT&&!same(this.motionRT)){this.retireTarget(this.motionRT);this.motionRT=null}
    this.updateTargetStats();
  }

  private lutFor(source:string|undefined){
    if(!source)return undefined;
    const cached=this.lutCache.get(source);if(cached){this.lutCache.delete(source);this.lutCache.set(source,cached);return cached}
    const lut=parseCube(source);if(lut.size*lut.size>this.maxTextureSize)throw new Error('LUT exceeds GPU texture size');
    const texture=new THREE.DataTexture(lut.rgba,lut.size*lut.size,lut.size,THREE.RGBAFormat,THREE.UnsignedByteType);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
    const entry={texture,size:lut.size,min:new THREE.Vector3(...lut.min as [number,number,number]),max:new THREE.Vector3(...lut.max as [number,number,number])};
    if(this.lutCache.size>=4){const key=this.lutCache.keys().next().value;if(key!==undefined){this.lutCache.get(key)?.texture.dispose();this.lutCache.delete(key)}}
    this.lutCache.set(source,entry);return entry;
  }
  // All legacy single-slot passes use the same program and uniform layout.
  // Keep one material and mutate its preallocated vectors; never cache by layer/stack.
  private effectMaterial(fx: EffectUniforms,index:number): THREE.ShaderMaterial {
    const sig='single-pass';
    let mat=this.effectMats.get(sig);
    if(!mat){
      mat=new THREE.ShaderMaterial({
        uniforms:{
          tInput:{value:null},flintLut:{value:null},flintLutSize:{value:0},flintLutMin:{value:new THREE.Vector3()},flintLutMax:{value:new THREE.Vector3(1,1,1)},
          flintEffectCount:{value:1},flintEffectTypes:{value:Array(16).fill(0)},
          flintEffectParams:{value:Array.from({length:16},()=>new THREE.Vector4())},
          flintEffectColors:{value:Array.from({length:16},()=>new THREE.Vector3())},
          flintFrame:{value:0},flintTransition:{value:new THREE.Vector4()},flintTransitionColor:{value:new THREE.Vector3()},
        },vertexShader:QUAD_VERT,fragmentShader:EFFECT_PASS_FRAG,transparent:true,depthTest:false,depthWrite:false,blending:THREE.NoBlending,
      });
      this.effectMats.set(sig,mat);
    }
    const u=mat.uniforms,lut=fx.types[index]===67?this.lutFor(fx.luts?.[index]):undefined;
    u.flintEffectTypes.value[0]=fx.types[index];
    u.flintEffectParams.value[0].copy(fx.params[index]);
    u.flintEffectColors.value[0].copy(fx.colors[index]);
    u.flintFrame.value=fx.frame??0;
    u.flintLut.value=lut?.texture??null;u.flintLutSize.value=lut?.size??0;
    if(lut){u.flintLutMin.value.copy(lut.min);u.flintLutMax.value.copy(lut.max)}
    else{u.flintLutMin.value.set(0,0,0);u.flintLutMax.value.set(1,1,1)}
    return mat;
  }

  get resultSize(): { width: number; height: number } {
    const t = this.lastResult;
    return { width: t ? t.w : 0, height: t ? t.h : 0 };
  }

  /**
   * Read the last composited frame back as RGBA bytes (bottom-up, OpenGL order).
   * Only used by the export driver - never during preview playback.
   */
  readPixels(): { data: Uint8Array; width: number; height: number } | null {
    const t = this.lastResult;
    if (!t||this.stats.shaderErrors.length) return null;
    const buffer = new Uint8Array(t.w * t.h * 4);
    try {
      this.renderer.readRenderTargetPixels(t.rt, 0, 0, t.w, t.h, buffer);
    } catch {
      return null;
    }
    // Targets contain straight linear RGBA; ImageData/export consumes straight sRGB.
    for (let i = 0; i < buffer.length; i += 4) {
      for (let c = 0; c < 3; c++) buffer[i + c] = linearToSRGBBytes[buffer[i + c]];
    }
    return { data: buffer, width: t.w, height: t.h };
  }

  /** Effect passes currently cached (diagnostics). */
  get effectMaterialCount() {
    return this.effectMats.size;
  }

  resetTemporal(){this.history.clear();this.updateTargetStats()}
  releaseRenderTargets(){
    this.history.clear();
    this.disposeTarget(this.a);
    this.disposeTarget(this.b);
    this.disposeTarget(this.motionRT);this.motionRT=null;
    this.disposeTarget(this.layerRT);
    this.disposeTarget(this.matteRT);
    this.disposeTarget(this.fxRT);
    this.disposeTarget(this.tmpRT);
    this.nestedTargets.forEach(pair=>pair.forEach(t=>this.disposeTarget(t)));this.nestedTargets=[];
    this.a = this.b = this.layerRT = this.matteRT = this.fxRT = this.tmpRT = null;
    this.lastResult = null;
    this.targetPool.clear();this.updateTargetStats();
  }
  dispose() {
    this.releaseRenderTargets();this.motionMat.dispose();this.temporalMat.dispose();this.lightWrapMat.dispose();this.spatialMat.dispose();this.advancedBlurMat.dispose();this.stylizationMat.dispose();this.energyMat.dispose();this.finishingMat.dispose();
    for (const m of this.effectMats.values()) m.dispose();
    this.effectMats.clear();
    for(const l of this.lutCache.values())l.texture.dispose();this.lutCache.clear();
    this.compMat.dispose();this.crossfadeMat.dispose();
    this.blitMat.dispose();this.dofMat.dispose();this.lensMat.dispose();this.displacementMat.dispose();
    this.quad.geometry.dispose();
    this.stats.targets = 0;
    this.stats.textureBytes = 0;
    this.stats.layers = 0;
    this.stats.adjustments = 0;
    this.stats.groups = 0;
    this.stats.maskBeforeEffects = 0;
  }

  private isLayered(items: RenderItem[]) {
    return items.some(
      i =>
        i.type === 'adjustment' ||
        i.type === 'group' ||
        i.mask ||
        (i.type === 'layer' && (i.crossfadePair || i.sourceOnly || i.displacement?.enabled || i.motionSamples?.length || i.matte || i.pin || (i.blend && i.blend !== 'normal') || (i.effects && i.effects.count > 0))),
    );
  }

  private setVisibility(scene: THREE.Scene, keep: Set<THREE.Object3D>, always?: THREE.Object3D[]) {
    const extra = new Set(always || []);
    scene.traverse(o => {
      const anyO = o as unknown as { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
      if (anyO.isMesh || anyO.isPoints || anyO.isLine || anyO.isSprite) {
        o.visible = keep.has(o) || extra.has(o);
      }
    });
  }

  private renderObjects(
    opts: RenderOptions,
    objects: THREE.Object3D[],
    target: Target | null,
    clearAlpha: number,
  ) {
    this.setVisibility(opts.scene, new Set(objects), opts.always);
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const background = opts.scene.background;
    try {
      // A scene background would make every isolated layer opaque.
      opts.scene.background = null;
      r.setRenderTarget(target ? target.rt : null);
      r.setClearColor(0x000000, clearAlpha);
      r.clear(true, true, true);
      r.render(opts.scene, opts.camera);
    } finally {
      opts.scene.background = background;
      r.setRenderTarget(prevTarget);
    }
    this.stats.passes++;
  }

  private renderMotionSamples(opts:RenderOptions,item:LayerPass,layerRT:Target):THREE.Texture|undefined{
    const samples=item.motionSamples;if(!samples||samples.length<2)return undefined;
    const r=this.renderer,scale=Math.min(1,1920/Math.max(layerRT.w,layerRT.h),Math.sqrt(2073600/(layerRT.w*layerRT.h))),w=Math.max(2,Math.round(layerRT.w*scale)),h=Math.max(2,Math.round(layerRT.h*scale));
    if(!this.motionRT||this.motionRT.w!==w||this.motionRT.h!==h){this.retireTarget(this.motionRT);this.motionRT=null;this.motionRT=this.makeTarget(w,h,false)}
    const target=this.motionRT;const prev=r.getRenderTarget(),auto=r.autoClear;
    try{
      r.setRenderTarget(target.rt);r.setClearColor(0,0);r.clear(true,false,false);r.setRenderTarget(prev);
      this.motionMat.uniforms.tSrc.value=layerRT.rt.texture;this.motionMat.uniforms.uWeight.value=1/samples.length;
      for(const sample of samples){try{sample.apply();this.renderObjects({...opts,always:[]},item.objects,layerRT,0);r.autoClear=false;this.drawQuad(this.motionMat,target)}finally{sample.restore();r.autoClear=auto}}
      return target.rt.texture;
    }finally{r.autoClear=auto;r.setRenderTarget(prev)}
  }

  private drawQuad(material: THREE.Material, target: Target | null) {
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    this.quad.material = material;
    r.setRenderTarget(target ? target.rt : null);
    const known=this.failedShaders.get(material);
    const debug=r.debug,previousHandler=debug?.onShaderError,previousCheck=debug?.checkShaderErrors;
    try{
      if(known)throw Error(known);
      if(debug){debug.checkShaderErrors=true;
      debug.onShaderError=(gl,program,vertex,fragment)=>{
        const message=('GPU shader compilation failed: '+[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join(' ')).slice(0,1200);
        this.failedShaders.set(material,message);
      };}
      if(material instanceof THREE.ShaderMaterial)material.uniformsNeedUpdate=true;
      r.render(this.quadScene,this.quadCam);
      const failed=this.failedShaders.get(material);if(failed)throw Error(failed);
    }catch(error){this.lastResult=null;this.stats.shaderErrors.push(error instanceof Error?error.message:String(error));throw error}
    finally{if(debug){debug.onShaderError=previousHandler;debug.checkShaderErrors=previousCheck??true}r.setRenderTarget(prevTarget)}
    this.stats.passes++;
  }

  private composite(
    layerTex: THREE.Texture,
    dstTex: THREE.Texture | null,
    params: { mask?: MaskRef | null; matteTex?: THREE.Texture | null; matte?: MatteKind; pin?: { tl: Pt; tr: Pt; br: Pt; bl: Pt } | null; opacity: number; blend: BlendMode; width: number; height: number; premultiplied?: boolean; adjustment?: boolean },
    out: Target,
  ) {
    const u = this.compMat.uniforms;
    u.tLayer.value = layerTex;
    u.tMask.value = params.mask ? params.mask.texture : null;
    u.uHasMask.value = params.mask ? 1 : 0;
    u.uMaskInvert.value = params.mask && params.mask.invert ? 1 : 0;
    u.tMatte.value = params.matteTex || null;
    u.uHasMatte.value = params.matteTex ? 1 : 0;
    u.uMatteType.value = MATTE_CODES[params.matte || 'alpha'];
    const pin = params.pin;
    const matrix = pin ? pinMatrix(pin, params.width, params.height) : null;
    if (matrix) {
      const m = matrixToGL(matrix);
      u.uPinInv.value.set(m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]);
      u.uHasPin.value = 1;
    } else {
      u.uHasPin.value = 0;
    }
    u.uOpacity.value = params.opacity;
    u.uPremultiplied.value = params.premultiplied ? 1 : 0;
    u.uAdjustment.value = params.adjustment ? 1 : 0;
    u.uBlend.value = Math.max(0, BLEND_MODES.indexOf(params.blend));
    u.uUseDst.value = dstTex ? 1 : 0;
    u.tDst.value = dstTex;
    this.drawQuad(this.compMat, out);
  }

  /**
   * Render one frame. Returns true when the layered path ran.
   * `direct` is used when nothing needs isolated passes, which keeps the
   * Phase 5 render cost identical for plain compositions.
   */
  render(opts: RenderOptions): boolean {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.stats.passes = 0;
    this.stats.fxProfile=[];this.fxProfiler.begin();this.stats.crossfadePairs=0;this.stats.crossfadeFallbacks=0;
    this.stats.fusedPreviewPasses=0;this.stats.matteSourceReuses=0;this.stats.temporalBypasses=0;this.stats.spatialPasses=0;this.stats.spatialBypasses=0;
    if(opts.temporal)this.history.begin(opts.temporal);
    this.stats.maskTextures = 0;
    this.stats.layers = 0;
    this.stats.adjustments = 0;
    this.stats.groups = 0;
    this.stats.maskBeforeEffects = 0;
    this.stats.shaderErrors = [];
    this.lastResult = null;

    const lens=normalizeDof(opts.dof),perspective=opts.camera instanceof THREE.PerspectiveCamera?opts.camera:null;
    const useDof=!!(lens&&lens.blurRadius>0&&perspective&&this.renderer.capabilities.isWebGL2);
    const depthCamera=opts.camera instanceof THREE.PerspectiveCamera||opts.camera instanceof THREE.OrthographicCamera?opts.camera:null;
    const hasSpatial=(items:RenderItem[]):boolean=>items.some(item=>!!item.effects?.types.slice(0,item.effects.count).some(isSpatialShader)||(item.type==='group'&&!!item.children&&hasSpatial(item.children)));
    const useSpatial=!!depthCamera&&this.renderer.capabilities.isWebGL2&&hasSpatial(opts.items);
    const distortion=Math.max(-.5,Math.min(.5,opts.lensDistortion||0));
    const layered =
      Math.abs(distortion)>.0001 || useDof || !!opts.offscreen ||
      this.isLayered(opts.items);
    this.stats.mode = layered ? 'composite' : 'direct';

    const allObjects = opts.items.flatMap(i => (i.type === 'adjustment' ? [] : i.objects));
    if (!layered) {
      if(++this.directFrames>=60&&(this.a||this.targetPool.size))this.releaseRenderTargets();
      if(opts.temporal)this.history.end();this.updateTargetStats();
      this.setVisibility(opts.scene, new Set(allObjects), opts.always);
      const r = this.renderer;
      r.setRenderTarget(null);
      if (opts.background) r.setClearColor(new THREE.Color(opts.background), 1);
      else r.setClearColor(0x000000, 0);
      r.clear(true, true, true);
      r.render(opts.scene, opts.camera);
      this.stats.passes = 1;
      this.stats.frameMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return false;
    }

    this.directFrames=0;
    if(opts.offscreen&&Math.max(opts.width,opts.height)>Math.min(this.maxTextureSize,4096)){this.stats.shaderErrors.push('Requested export exceeds the GPU texture limit. Choose a lower resolution.');return false}
    const needs:TargetNeeds={matte:false,effects:useDof,motion:false,temporal:false,depth:0};
    const inspect=(items:RenderItem[],level:number)=>{
      needs.depth=Math.max(needs.depth,level);
      for(const item of items){
        if(stackReady(item.effects)){needs.effects=true;needs.temporal ||= !!item.effects?.types.slice(0,item.effects.count).some(isTemporalShader)}
        if(item.type==='layer'){
          needs.matte ||= !!item.matte||!!item.displacement?.enabled;
          needs.effects ||= !!item.displacement?.enabled;
          needs.motion ||= !!item.motionSamples&&item.motionSamples.length>=2;
        }else if(item.type==='group'&&item.children?.length)inspect(item.children,level+1);
      }
    };
    inspect(opts.items,0);const depth=needs.depth;
    if(depth>3){this.stats.shaderErrors.push('Isolated group nesting exceeds 3 levels.');return false}
    const budget=targetBudget(this.mobile,!!opts.offscreen),reserve=needs.temporal&&opts.temporal?(this.mobile?16:32)*1024*1024:0;
    this.stats.targetBudgetBytes=budget;
    const plan=planTargetSize(opts.width,opts.height,opts.offscreen?1:opts.scale??1,this.maxTextureSize,budget,needs,reserve,!!opts.offscreen);
    if(!plan){this.stats.shaderErrors.push('Render target memory budget exceeded. Lower export resolution or simplify the composition.');return false}
    this.stats.targetScale=Math.min(plan.width/opts.width,plan.height/opts.height);
    if(!needs.temporal)this.history.clear();
    // Clear stale spares before allocating a different resolution if the budget is tight.
    if(plan.bytes+reserve+this.targetPool.bytes>budget)this.targetPool.clear();
    this.ensureSize(plan.width,plan.height,useDof||useSpatial,needs);
    const tw=this.a!.w,th=this.a!.h;
    if(this.nestedTargets.some(pair=>pair[0].w!==tw||pair[0].h!==th)){
      this.nestedTargets.forEach(pair=>pair.forEach(t=>this.retireTarget(t)));this.nestedTargets=[];
    }
    while(this.nestedTargets.length>depth)this.nestedTargets.pop()!.forEach(t=>this.retireTarget(t));
    while(this.nestedTargets.length<depth)this.nestedTargets.push([this.makeTarget(tw,th,false),this.makeTarget(tw,th,false)]);
    if(plan.bytes+reserve+this.targetPool.bytes>budget)this.targetPool.clear();
    this.updateTargetStats();
    const a = this.a!,
      b = this.b!,
      layerRT = this.layerRT!,
      matteRT = this.matteRT!,
      fxTarget = this.fxRT!,
      tmpTarget = this.tmpRT!;

    const applyEffects = (input: THREE.Texture, fx: EffectUniforms,itemId:string,backdrop?:THREE.Texture,depthTexture?:THREE.DepthTexture) => {
      let texture = input;
      for (let i = 0; i < Math.min(16, fx.count); i++) {
        // Each effect samples the previous result, never its own attachment.
        const out = texture === fxTarget.rt.texture ? tmpTarget : fxTarget;
        const type=fx.types[i],profile=!!opts.profileEffects,started=profile?performance.now():0,passesBefore=this.stats.passes;
        try{
        if(isFinishingShader(type)){
          const u=this.finishingMat.uniforms;u.tInput.value=texture;u.uParams.value.copy(fx.params[i]);u.uColor.value.copy(fx.colors[i]);u.uAspect.value=tw/th;u.uMode.value=type;
          this.drawQuad(this.finishingMat,out);texture=out.rt.texture;continue;
        }
        if(isEnergyShader(type)){
          const u=this.energyMat.uniforms;u.tInput.value=texture;u.uParams.value.copy(fx.params[i]);u.uColor.value.copy(fx.colors[i]);u.uAspect.value=tw/th;u.uTime.value=fx.frame??0;u.uMode.value=type;
          this.drawQuad(this.energyMat,out);texture=out.rt.texture;continue;
        }
        if(isStylizationShader(type)){
          const u=this.stylizationMat.uniforms;u.tInput.value=texture;u.uParams.value.copy(fx.params[i]);u.uColor.value.copy(fx.colors[i]);u.uAspect.value=tw/th;u.uTime.value=fx.frame??0;u.uMode.value=type;
          this.drawQuad(this.stylizationMat,out);texture=out.rt.texture;continue;
        }
        if(isAdvancedBlurShader(type)){
          const u=this.advancedBlurMat.uniforms;u.tInput.value=texture;u.uParams.value.copy(fx.params[i]);u.uAspect.value=tw/th;u.uMode.value=type;u.uTaps.value=blurTapCount(!!opts.offscreen,Math.min(tw/opts.width,th/opts.height));
          this.drawQuad(this.advancedBlurMat,out);texture=out.rt.texture;continue;
        }
        if(isSpatialShader(type)){
          // Original surface depth remains aligned only before image-space effects.
          if(!depthTexture||!depthCamera||!canUseSpatialDepth({webgl2:this.renderer.capabilities.isWebGL2,camera:true,flattened:false,motionBlurred:false,slot:i})){this.stats.spatialBypasses++;if(opts.offscreen)throw Error('Spatial FX requires a depth-writing layer and must be first in its effect stack.');continue}
          const u=this.spatialMat.uniforms;u.tInput.value=texture;u.tDepth.value=depthTexture;u.uParams.value.copy(fx.params[i]);u.uColor.value.copy(fx.colors[i]);u.uClip.value.set(depthCamera.near,depthCamera.far);u.uPerspective.value=depthCamera instanceof THREE.PerspectiveCamera;u.uMode.value=type;
          this.drawQuad(this.spatialMat,out);texture=out.rt.texture;this.stats.spatialPasses++;continue;
        }
        if(isBackdropWrap(type)){
          if(!backdrop)continue;
          const u=this.lightWrapMat.uniforms;u.tInput.value=texture;u.tBackdrop.value=backdrop;u.uParams.value.copy(fx.params[i]);
          this.drawQuad(this.lightWrapMat,out);texture=out.rt.texture;continue;
        }
        if(isTemporalShader(type)){
          if(!opts.temporal){this.stats.temporalBypasses++;continue}
          const [hw,hh]=temporalDimensions(tw,th),entry=this.history.get(JSON.stringify([itemId,fx.key,i,type]),hw,hh);
          if(!entry){this.stats.temporalBypasses++;if(opts.offscreen)throw Error('Temporal FX history budget exceeded. Reduce active temporal effects.');continue}
          const u=this.temporalMat.uniforms;u.tCurrent.value=texture;u.tPrevious.value=entry.hasPrevious?entry.previous.rt.texture:texture;u.uMode.value=type;u.uParams.value.set(fx.params[i].x,fx.params[i].y);u.uHistory.value=entry.hasPrevious;
          this.drawQuad(this.temporalMat,out);
          u.tCurrent.value=type===86||type===87?texture:out.rt.texture;u.tPrevious.value=u.tCurrent.value;u.uHistory.value=false;
          this.drawQuad(this.temporalMat,entry.current);
          texture=out.rt.texture;continue;
        }
        const mat = this.effectMaterial(fx,i);
        mat.uniforms.tInput.value = texture;
        this.drawQuad(mat, out);
        texture = out.rt.texture;
        }finally{if(profile)this.fxProfiler.record(type,this.stats.passes-passesBefore,performance.now()-started,tw,th,Math.min(tw/opts.width,th/opts.height),!!opts.offscreen)}
      }
      return texture;
    };

    // Only retain the most recent raw source within this render invocation.
    // No cross-frame cache: source transforms, lighting and media may change.
    let lastMatteSource:LayerPass|undefined;
    const renderMatteSource=(source:LayerPass|undefined)=>{
      if(!opts.offscreen&&source&&source===lastMatteSource&&!source.motionSamples?.length){this.stats.matteSourceReuses++;return}
      lastMatteSource=undefined;
      this.renderObjects({...opts,always:[]},source?.objects||[],matteRT,0);
      if(!opts.offscreen&&source&&!source.motionSamples?.length)lastMatteSource=source;
    };
    const renderItems=(items:RenderItem[],level:number,pair:[Target,Target],background:string|null):Target=>{
      let [acc,spare]=pair;
      this.renderer.setRenderTarget(acc.rt);
      this.renderer.setClearColor(background?new THREE.Color(background):0x000000,background?1:0);
      this.renderer.clear(true,true,true);this.renderer.setRenderTarget(null);
      const byId=new Map<string,LayerPass>();
      for(const item of items)if(item.type==='layer')byId.set(item.id,item);
      const swap=()=>{const old=acc;acc=spare;spare=old;};
    for(let index=0;index<items.length;index++){
      const item=items[index],next=items[index+1];
      if(item.type==='layer'&&item.crossfadePair){
        if(next?.type==='layer'&&canPairCrossfade(item,next,useDof)){
          // Both materials already supply complementary alpha weights. Do not source-over one against the other.
          this.renderObjects({...opts,always:[]},item.objects,layerRT,0);
          this.composite(layerRT.rt.texture,null,{premultiplied:true,opacity:1,blend:'normal',width:opts.width,height:opts.height},tmpTarget);
          this.renderObjects({...opts,always:[]},next.objects,layerRT,0);
          const u=this.crossfadeMat.uniforms;u.tFirst.value=tmpTarget.rt.texture;u.tSecond.value=layerRT.rt.texture;u.tDst.value=acc.rt.texture;
          this.drawQuad(this.crossfadeMat,spare);swap();this.stats.crossfadePairs++;this.stats.layers+=2;lastMatteSource=undefined;index++;continue;
        }
        this.stats.crossfadeFallbacks++;
      }
      if (item.type === 'adjustment') {
        if (!stackReady(item.effects)) continue;
        const adjusted = applyEffects(acc.rt.texture, item.effects!,item.id);
        const adjBlend = item.blend || 'normal';
        this.composite(adjusted, acc.rt.texture, {
          adjustment: true,
          mask: item.mask || null,
          opacity: item.opacity ?? 1,
          blend: adjBlend,
          width: opts.width,
          height: opts.height,
        }, spare);
        swap();
        this.stats.adjustments++;
        continue;
      }

      if(item.type==='layer'&&item.sourceOnly)continue;
      if (item.type === 'group') this.stats.groups++;
      const itemMatte = item.type === 'layer' ? item.matte : null;
      const itemPin = item.type === 'layer' ? item.pin : null;
      const itemEffects = item.effects;
      let matteTex: THREE.Texture | null = null;

      if(item.type==='group'&&item.children?.length)lastMatteSource=undefined;
      const nested=item.type==='group'&&item.children?.length?renderItems(item.children,level+1,this.nestedTargets[level],null):null;
      if(nested)lastMatteSource=undefined;
      const blurred=!nested&&item.type==='layer'?this.renderMotionSamples(opts,item,layerRT):undefined;
      if(!nested&&!blurred)this.renderObjects(opts,item.objects,layerRT,0);
      let layerTex:THREE.Texture=nested?nested.rt.texture:blurred||layerRT.rt.texture;
      const maskOrder: MaskOrder = item.maskOrder || 'after';
      const hasMask = !!item.mask;

      // Object passes use hardware premultiplied alpha; the graph uses straight RGBA.
      // Clip here for mask-before, then effects can expand the clipped source.
      const fuse=canFusePreviewPass({offscreen:!!opts.offscreen,effects:stackReady(itemEffects),dof:useDof,displacement:item.type==='layer'&&!!item.displacement?.enabled,pin:!!itemPin,mask:hasMask,matte:!!itemMatte,motion:!!blurred,blend:item.blend||'normal'});
      if(!fuse){this.composite(layerTex, null, {
        mask: hasMask && maskOrder === 'before' && stackReady(itemEffects) ? item.mask! : null,
        premultiplied: !nested,
        opacity: 1,
        blend: 'normal',
        width: opts.width,
        height: opts.height,
      }, tmpTarget);
      layerTex = tmpTarget.rt.texture;
      }else this.stats.fusedPreviewPasses++;
      if (hasMask && maskOrder === 'before' && stackReady(itemEffects)) this.stats.maskBeforeEffects++;

      if (stackReady(itemEffects)) {
        layerTex = applyEffects(layerTex, itemEffects!,item.id,acc.rt.texture,useSpatial&&!nested&&!blurred?layerRT.rt.depthTexture??undefined:undefined);
      }

      if(!nested&&!blurred&&useDof&&lens&&perspective&&layerRT.rt.depthTexture){
        const out=layerTex===fxTarget.rt.texture?tmpTarget:fxTarget;
        const u=this.dofMat.uniforms;u.tInput.value=layerTex;u.tDepth.value=layerRT.rt.depthTexture;
        u.uTexel.value.set(1/layerRT.w,1/layerRT.h);u.uLens.value.set(lens.focusDistance,lens.focusRange,lens.blurRadius*layerRT.h/1080,0);u.uClip.value.set(perspective.near,perspective.far);u.uAperture.value.set(opts.dof?.blades??12,opts.dof?.anamorphic??1);
        this.drawQuad(this.dofMat,out);layerTex=out.rt.texture;
      }
      const displacement=item.type==='layer'?item.displacement:undefined;
      if(displacement?.enabled&&displacement.sourceId!==item.id){const source=byId.get(displacement.sourceId);
        if(source?.objects.length){renderMatteSource(source);const out=layerTex===fxTarget.rt.texture?tmpTarget:fxTarget,u=this.displacementMat.uniforms;u.tInput.value=layerTex;u.tMap.value=matteRT.rt.texture;u.uAmount.value.set(displacement.x/opts.width,-displacement.y/opts.height);u.uChannels.value.set(CHANNELS.indexOf(displacement.channelX),CHANNELS.indexOf(displacement.channelY));u.uEdge.value=displacement.edge==='repeat'?2:displacement.edge==='clamp'?1:0;this.drawQuad(this.displacementMat,out);layerTex=out.rt.texture}
      }
      if(itemMatte){const src=byId.get(itemMatte.sourceId);renderMatteSource(src);matteTex=matteRT.rt.texture}
      const compositeMask = hasMask && !(maskOrder === 'before' && stackReady(itemEffects)) ? item.mask! : null;
      const blend = item.blend || 'normal';
      this.composite(layerTex, acc.rt.texture, {
        mask: compositeMask,
        premultiplied:fuse&&!nested,
        matteTex,
        matte: itemMatte?.type,
        pin: itemPin || null,
        opacity: item.opacity ?? 1,
        blend,
        width: opts.width,
        height: opts.height,
      }, spare);
      swap();
      this.stats.layers++;
    }


      return acc;
    };
    let acc=renderItems(opts.items,0,[a,b],opts.background);
    if(Math.abs(distortion)>.0001){const dst=acc===a?b:a;this.lensMat.uniforms.tInput.value=acc.rt.texture;this.lensMat.uniforms.uDistortion.value=distortion;this.lensMat.uniforms.uAspect.value=opts.width/opts.height;this.drawQuad(this.lensMat,dst);acc=dst}
    if(opts.temporal)this.history.end();
    if(plan.bytes+reserve+this.targetPool.bytes>budget)this.targetPool.clear();
    this.updateTargetStats();
    this.stats.fxProfile=this.fxProfiler.snapshot();
    this.lastResult = acc;
    if (opts.offscreen) {
      this.stats.frameMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return true;
    }

    // final blit to the visible canvas
    this.blitMat.uniforms.tSrc.value = acc.rt.texture;
    const r = this.renderer;
    r.setRenderTarget(null);
    if (opts.background) r.setClearColor(new THREE.Color(opts.background), 1);
    else r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    this.drawQuad(this.blitMat,null);
    this.stats.frameMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return true;
  }
}
