import {AUDIO_BUSES,defaultMix,dbGain,impulseSample,type AudioRack,type AudioBus,type AudioMix} from './audioProduction';
const impulses=new WeakMap<BaseAudioContext,Map<number,AudioBuffer>>();
function impulse(ctx:BaseAudioContext,decay:number){
 let cache=impulses.get(ctx);if(!cache){cache=new Map();impulses.set(ctx,cache)}const length=Math.round(ctx.sampleRate*decay),hit=cache.get(length);if(hit)return hit;
 const b=ctx.createBuffer(2,length,ctx.sampleRate);for(let c=0;c<2;c++){const data=b.getChannelData(c);for(let i=0;i<length;i++)data[i]=impulseSample(i,c,length)}
 if(cache.size>=4){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first)}cache.set(length,b);return b;
}
export function connectRack(ctx:BaseAudioContext,input:AudioNode,output:AudioNode,p?:AudioRack){
 const nodes:AudioNode[]=[];let tail=input;
 const append=<T extends AudioNode>(node:T)=>{tail.connect(node);nodes.push(node);tail=node;return node};
 if(p?.enabled){
 if(p.highpass>20){const f=append(ctx.createBiquadFilter());f.type='highpass';f.frequency.value=Math.min(ctx.sampleRate*.45,p.highpass);f.Q.value=.707}
 const bands:[BiquadFilterType,number,number][]=[['lowshelf',120,p.low],['peaking',400,p.lowMid],['peaking',2500,p.highMid],['highshelf',8000,p.high]];
 for(const [type,freq,gain] of bands)if(gain!==0){const f=append(ctx.createBiquadFilter());f.type=type;f.frequency.value=Math.min(freq,ctx.sampleRate*.45);f.Q.value=.85;f.gain.value=gain}
 if(p.compressor){const d=append(ctx.createDynamicsCompressor());d.threshold.value=p.threshold;d.ratio.value=p.ratio;d.knee.value=12;d.attack.value=p.attack/1000;d.release.value=p.release/1000}
 if(p.makeup!==0)append(ctx.createGain()).gain.value=dbGain(p.makeup);
 if(p.reverb>0){const dry=ctx.createGain(),wet=ctx.createGain(),conv=ctx.createConvolver();nodes.push(dry,wet,conv);dry.gain.value=1-p.reverb;wet.gain.value=p.reverb;conv.buffer=impulse(ctx,p.decay);tail.connect(dry);tail.connect(conv);conv.connect(wet);dry.connect(output);wet.connect(output);return ()=>{input.disconnect();nodes.forEach(n=>n.disconnect())}}
 }
 tail.connect(output);return ()=>{input.disconnect();nodes.forEach(n=>n.disconnect())};
}
export function createMixGraph(ctx:BaseAudioContext,destination:AudioNode,settings:AudioMix=defaultMix(),meter=false){
 const master=ctx.createGain(),limiter=ctx.createDynamicsCompressor(),analyser=meter?ctx.createAnalyser():undefined;
 limiter.threshold.value=-1;limiter.ratio.value=20;limiter.knee.value=0;limiter.attack.value=.001;limiter.release.value=.08;
 const output=ctx.createGain();if(analyser){analyser.fftSize=512;analyser.smoothingTimeConstant=.75;output.connect(analyser);analyser.connect(destination)}else output.connect(destination);
 const buses=Object.fromEntries(AUDIO_BUSES.map(k=>{const g=ctx.createGain();g.connect(master);return [k,g]})) as Record<AudioBus,GainNode>;
 let active:boolean|undefined;
 const apply=(s:AudioMix)=>{const t=ctx.currentTime;master.gain.setValueAtTime(s.master,t);for(const k of AUDIO_BUSES)buses[k].gain.setValueAtTime(s[k],t);
 if(active!==s.limiter){master.disconnect();limiter.disconnect();if(s.limiter){master.connect(limiter);limiter.connect(output)}else master.connect(output);active=s.limiter}};
 apply(settings);return {master,buses,output,analyser,apply};
}
export type MixGraph=ReturnType<typeof createMixGraph>;
