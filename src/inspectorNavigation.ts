export const INSPECTOR_GROUPS=[
 {name:'Essentials',sections:['TRANSFORM','TIMING','PARENTING','LAYER ACTIONS','PRE-COMPOSITION']},
 {name:'Design',sections:['VECTOR SHAPE','TRIM PATH','STROKE STYLE','SHAPE MODIFIERS','TYPOGRAPHY','TEXT GEOMETRY','3D TEXT','MATERIAL']},
 {name:'Motion',sections:['KEYFRAMES','GRAPH EDITOR','MOTION PATH','MOTION EXPRESSIONS','ANIMATION PRESETS','TEXT ANIMATION','RETIME','MOTION BLUR']},
 {name:'Compositing',sections:['EFFECT STACK','COMPOSITING','MASKS','TRACK MATTE','CORNER PIN']},
 {name:'Scene',sections:['PHYSICAL LENS','SCENE LIGHTING','PARTICLE EMITTER']},
 {name:'Sound',sections:['AUDIO','AUDIO REACTIVE']},
] as const;
const aliases:Record<string,string>={'TRANSFORM':'position rotation scale opacity size','TIMING':'start duration trim','RETIME':'speed reverse time remap slow motion','PHYSICAL LENS':'camera focus aperture bokeh focal length shake','SCENE LIGHTING':'lights shadow fog reflection','MATERIAL':'metalness roughness emission','COMPOSITING':'blend displacement channels reference','MASKS':'cutout feather opacity path','TRACK MATTE':'alpha luma red green blue','AUDIO':'equalizer compressor mixer reverb spectrum','AUDIO REACTIVE':'bass beat frequency visualizer','MOTION EXPRESSIONS':'spring gravity wiggle physics','VECTOR SHAPE':'nodes bezier path fill gradient','GRAPH EDITOR':'curves easing interpolation','STROKE STYLE':'outline dash taper width','LAYER ACTIONS':'duplicate delete split group','PARTICLE EMITTER':'sparks smoke rain snow','TEXT GEOMETRY':'curve warp spacing','TYPOGRAPHY':'font letter color text','MOTION BLUR':'shutter exposure','EFFECT STACK':'filter effects color grading'};
export function inspectorGroups(sections:readonly string[],query=''){
 const available=new Set(sections),terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 const matches=(s:string)=>terms.every(t=>(s+' '+(aliases[s]||'')).toLowerCase().includes(t));
 const result=INSPECTOR_GROUPS.map(g=>({name:g.name,sections:g.sections.filter(s=>available.has(s)&&matches(s)) as string[]})).filter(g=>g.sections.length);
 const known=new Set<string>(INSPECTOR_GROUPS.flatMap(g=>[...g.sections]));const other=[...available].filter(s=>!known.has(s)&&matches(s));if(other.length)result.push({name:'Other' as any,sections:other});
 return result;
}
export const inspectorLabel=(s:string)=>s.toLowerCase().replace(/^\w|\b3d\b/g,m=>m.toUpperCase());
