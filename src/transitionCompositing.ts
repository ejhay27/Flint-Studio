/** Blend two already-weighted, premultiplied clip contributions exactly once. */
export function mixTransitionContributions(a:readonly number[],b:readonly number[]):[number,number,number,number]{
 const alpha=Math.max(0,Math.min(1,a[3]+b[3]));
 return alpha>1e-5?[(a[0]+b[0])/alpha,(a[1]+b[1])/alpha,(a[2]+b[2])/alpha,alpha]:[0,0,0,0];
}
export type CrossfadeCandidate={type:string;crossfadePair?:string;blend?:string;opacity?:number;mask?:unknown;matte?:unknown;pin?:unknown;effects?:{count:number}|null;motionSamples?:unknown[];displacement?:{enabled?:boolean};sourceOnly?:boolean};
export function canPairCrossfade(a:CrossfadeCandidate|undefined,b:CrossfadeCandidate|undefined,dof=false){
 const plain=(x:CrossfadeCandidate)=>x.type==='layer'&&(!x.blend||x.blend==='normal')&&(x.opacity??1)===1&&!x.mask&&!x.matte&&!x.pin&&!x.effects?.count&&!x.motionSamples?.length&&!x.displacement?.enabled&&!x.sourceOnly;
 return !!(!dof&&a&&b&&a.crossfadePair&&a.crossfadePair===b.crossfadePair&&plain(a)&&plain(b));
}
export const CROSSFADE_PAIR_FRAG=`
varying vec2 vUv;
uniform sampler2D tFirst;
uniform sampler2D tSecond;
uniform sampler2D tDst;
void main(){
 // First contribution is normalized straight RGBA; second is raw premultiplied.
 vec4 a=texture2D(tFirst,vUv),b=texture2D(tSecond,vUv),d=texture2D(tDst,vUv);
 float alpha=clamp(a.a+b.a,0.,1.);
 vec3 premul=a.rgb*a.a+b.rgb;
 float outAlpha=alpha+d.a*(1.-alpha);
 vec3 outRgb=premul+d.rgb*d.a*(1.-alpha);
 gl_FragColor=vec4(outAlpha>1e-5?outRgb/outAlpha:vec3(0.),outAlpha);
}
`;
