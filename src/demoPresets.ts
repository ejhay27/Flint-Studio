import type {EffectDefinition,EffectInstance} from './effects';
import type {TextAnimation} from './typography';
import type {AnimationPreset,PresetName} from './animationPresets';
export type DemoStrength='soft'|'default'|'strong';
export const DEMO_STRENGTHS:DemoStrength[]=['soft','default','strong'];
export const DEMO_LABELS:Record<DemoStrength,string>={soft:'Soft',default:'Default',strong:'Strong'};
export const PRESET_DESCRIPTIONS:Record<PresetName,string>={fade:'Gradually changes layer opacity.', 'slide-left':'Moves horizontally from or toward the left.','slide-right':'Moves horizontally from or toward the right.','slide-up':'Moves upward or arrives from above.','slide-down':'Moves downward or arrives from below.',scale:'Shrinks or grows around the layer center.',pop:'Scales with a small overshoot.',spin:'Rotates the layer around its center.',float:'Gently moves up and down.',pulse:'Repeats a subtle change in size.',sway:'Rocks the layer from side to side.',orbit:'Moves in a circular trajectory.'};
const textDescriptions:Record<string,string>={
 'fade-in':'Gradually reveals text through opacity.','slide-up':'Slides text upward into its final position.','slide-down':'Slides text downward into place.','slide-left':'Moves text in from the left.','slide-right':'Moves text in from the right.','zoom-in':'Grows text into its final size.','zoom-out':'Shrinks text toward its final size.','spin-in':'Rotates text into place.','flip-in':'Flips text around its vertical axis.','bounce-in':'Reveals text with a bouncing movement.','elastic-in':'Scales text with an elastic overshoot.','blur-reveal':'Brings blurred text into focus.','glitch-reveal':'Reveals text with irregular flickering.','stretch-reveal':'Stretches text before settling.','tracking-reveal':'Animates character spacing into place.','mask-reveal':'Reveals text with the mask animation.','character-cascade':'Reveals characters in sequence.','word-cascade':'Reveals words one after another.','line-cascade':'Reveals lines in sequence.','typewriter':'Reveals individual characters as if typed.','text-scramble':'Cycles characters before revealing the text.','perspective-reveal':'Tilts text into a frontal view.','3d-rotation-reveal':'Rotates text about its horizontal axis.','fade-out':'Gradually lowers text opacity.','slide-out':'Moves text away from its resting position.','zoom-out-exit':'Scales text away at the end.','spin-out':'Rotates text out of view.','flip-out':'Flips text away from the viewer.','bounce-out':'Bounces text as it exits.','elastic-out':'Applies an elastic scale as text exits.','blur-out':'Blurs text as it disappears.','glitch-out':'Flickers text during its exit.','shrink':'Reduces text size.','stretch-out':'Stretches text during its exit.','character-disappear':'Removes characters in sequence.','reverse-typewriter':'Hides typed characters progressively.','mask-disappear':'Hides text with the mask animation.','perspective-exit':'Tilts text away from the viewer.','3d-rotation-exit':'Rotates text out around its horizontal axis.','wave':'Moves text in a repeated wave.','floating':'Gently raises and lowers text.','pulse':'Repeats small scale changes.','swing':'Rocks text back and forth.','wiggle':'Adds a repeated rotational wobble.','bounce':'Repeats a bouncing motion.','breathing':'Slowly expands and contracts text.','rotation':'Continuously rotates text.','color-cycling':'Cycles text through colors.','gradient-movement':'Moves the gradient across text.','neon-flicker':'Flickers text brightness or opacity.','glitch-loop':'Repeats glitch-like text changes.','tracking-loop':'Repeatedly changes character spacing.','character-oscillation':'Moves individual characters in a repeating pattern.','word-oscillation':'Moves words in a repeating pattern.','3d-orbit':'Repeatedly rotates text around a vertical axis.'};
export const textAnimationDescription=(id:string,fallback='Text animation')=>textDescriptions[id]||fallback;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
/** Vary a meaningful intensity parameter; never scale color, seed, axis or unrelated geometry. */
export function effectPreset(def:EffectDefinition,strength:DemoStrength):Record<string,number|string>{
 const params=Object.fromEntries(def.params.map(p=>[p.key,p.initial]));if(strength==='default')return params;
 const candidate=['strength','amount','amplitude','offset','radius','stops','brightness','gamma','contrast','levels','size','tolerance','angle'].map(key=>def.params.find(p=>p.key===key&&typeof p.initial==='number')).find(Boolean);
 if(!candidate||typeof candidate.initial!=='number')return params;
 const neutral=def.id==='saturation'||candidate.key==='gamma'||candidate.key==='contrast'?1:0,ratio=strength==='soft'?.5:1.55;
 let value=neutral+(candidate.initial-neutral)*ratio;
 if(candidate.key==='levels'||candidate.key==='size')value=candidate.initial/ratio;
 if(candidate.initial===neutral&&candidate.key==='brightness')value=strength==='soft'?.08:.24;
 value=clamp(value,candidate.min??-100000,candidate.max??100000);
 if(candidate.step&&candidate.step>=1)value=Math.round(value);
 params[candidate.key]=value;return params;
}
export function effectPresetNames(def:EffectDefinition):DemoStrength[]{const base=JSON.stringify(effectPreset(def,'default'));return DEMO_STRENGTHS.filter(s=>s==='default'||JSON.stringify(effectPreset(def,s))!==base)}
export const withEffectPreset=(instance:EffectInstance,def:EffectDefinition,s:DemoStrength):EffectInstance=>({...instance,params:effectPreset(def,s)});
export function textPreset(a:TextAnimation,s:DemoStrength):TextAnimation{
 if(s==='default')return a;const k=s==='soft'?.55:1.5;
 return {...a,duration:Math.max(1,Math.round(a.duration*(s==='soft'?1.35:.8))),amplitude:a.amplitude*k,rotation:a.rotation*k,intensity:a.intensity*k,blur:a.blur*k,frequency:a.frequency*(s==='soft'?.75:1.25),scale:Math.min(1,Math.max(.05,1-(1-a.scale)*k))};
}
export function motionPreset(a:AnimationPreset,s:DemoStrength):AnimationPreset{
 return s==='default'?a:{...a,strength:clamp(a.strength*(s==='soft'?.55:1.5),0,300),duration:clamp(a.duration*(s==='soft'?1.25:.8),.05,120)};
}
