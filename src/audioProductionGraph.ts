import {AUDIO_BUSES,defaultMix,dbGain,impulseSample,eqBands,normalizeRack,echoTaps,saturationCurve,gateCurve,type AudioRack,type AudioBus,type AudioMix} from './audioProduction';
const impulses=new WeakMap<BaseAudioContext,Map<number,AudioBuffer>>();
function impulse(ctx:BaseAudioContext,decay:number){
 let cache=impulses.get(ctx);if(!cache){cache=new Map();impulses.set(ctx,cache)}const length=Math.round(ctx.sampleRate*decay),hit=cache.get(length);if(hit)return hit;
 const b=ctx.createBuffer(2,length,ctx.sampleRate);for(let c=0;c<2;c++){const data=b.getChannelData(c);for(let i=0;i<length;i++)data[i]=impulseSample(i,c,length)}
 if(cache.size>=4){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first)}cache.set(length,b);return b;
}
export function connectRack(ctx:BaseAudioContext,input:AudioNode,output:AudioNode,inputRack?:AudioRack,timelineOrigin=0){
 const p=normalizeRack(inputRack);
 const nodes:AudioNode[]=[],oscillators:OscillatorNode[]=[];let tail=input;
 const own=<T extends AudioNode>(node:T)=>{nodes.push(node);return node};
 const parallel=(mix:number,wetPath:(source:AudioNode,sink:AudioNode)=>void)=>{const dry=own(ctx.createGain()),wet=own(ctx.createGain()),sum=own(ctx.createGain());dry.gain.value=1-mix;wet.gain.value=mix;tail.connect(dry);dry.connect(sum);wetPath(tail,wet);wet.connect(sum);tail=sum};
 const append=<T extends AudioNode>(node:T)=>{tail.connect(node);nodes.push(node);tail=node;return node};
 if(p?.enabled){
 if(p.gate){
  const stereo=own(ctx.createGain());stereo.channelCount=2;stereo.channelCountMode='explicit';stereo.channelInterpretation='speakers';
  const split=own(ctx.createChannelSplitter(2)),envelope=own(ctx.createGain());envelope.gain.value=.5;tail.connect(stereo);stereo.connect(split);
  const rect=Float32Array.from({length:1025},(_,i)=>Math.abs(2*i/1024-1));
  for(let c=0;c<2;c++){const sh=own(ctx.createWaveShaper());sh.curve=rect;split.connect(sh,c);sh.connect(envelope)}
  const smooth=own(ctx.createBiquadFilter());smooth.type='lowpass';smooth.frequency.value=1000/(2*Math.PI*p.gateResponse!);smooth.Q.value=.5;envelope.connect(smooth);
  const control=own(ctx.createWaveShaper());control.curve=gateCurve(p.gateThreshold!,p.gateRange!);smooth.connect(control);
  const gated=append(ctx.createGain());gated.gain.value=0;control.connect(gated.gain);
 }
 for(const band of eqBands(p,ctx.sampleRate)){const f=append(ctx.createBiquadFilter());f.type=band.type;f.frequency.value=band.frequency;f.Q.value=band.Q;f.gain.value=band.gain}
 if(p.compressor){const d=append(ctx.createDynamicsCompressor());d.threshold.value=p.threshold;d.ratio.value=p.ratio;d.knee.value=12;d.attack.value=p.attack/1000;d.release.value=p.release/1000}
 if(p.driveMix){parallel(p.driveMix,(src,sink)=>{const sh=own(ctx.createWaveShaper());sh.curve=saturationCurve(p.driveDb!);sh.oversample='2x';src.connect(sh);sh.connect(sink)})}
 if(p.makeup!==0)append(ctx.createGain()).gain.value=dbGain(p.makeup);
 if(p.chorusMix){parallel(p.chorusMix,(src,sink)=>{const delay=own(ctx.createDelay(.05));delay.delayTime.value=.015;src.connect(delay);delay.connect(sink);const lfo=own(ctx.createOscillator()),depth=own(ctx.createGain());depth.gain.value=p.chorusDepth!/1000;lfo.frequency.value=p.chorusRate!;const phase=(timelineOrigin+ctx.currentTime)*p.chorusRate!*Math.PI*2;lfo.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(phase)]),new Float32Array([0,Math.cos(phase)]),{disableNormalization:true}));lfo.connect(depth);depth.connect(delay.delayTime);lfo.start();oscillators.push(lfo)})}
 if(p.delayMix){const dry=own(ctx.createGain()),sum=own(ctx.createGain());dry.gain.value=1-p.delayMix;tail.connect(dry);dry.connect(sum);for(const tap of echoTaps(p)){const delay=own(ctx.createDelay(2)),gain=own(ctx.createGain());delay.delayTime.value=tap.seconds;gain.gain.value=tap.gain;tail.connect(delay);delay.connect(gain);gain.connect(sum)}tail=sum}
 if(p.reverb>0){parallel(p.reverb,(src,sink)=>{const conv=own(ctx.createConvolver());conv.buffer=impulse(ctx,p.decay);let wetSource=src;if(p.preDelay){const delay=own(ctx.createDelay(.15));delay.delayTime.value=p.preDelay/1000;src.connect(delay);wetSource=delay}wetSource.connect(conv);if(p.damping!<18000){const damp=own(ctx.createBiquadFilter());damp.type='lowpass';damp.frequency.value=Math.min(ctx.sampleRate*.45,p.damping!);damp.Q.value=.707;conv.connect(damp);damp.connect(sink)}else conv.connect(sink)})}
 }
 tail.connect(output);return ()=>{oscillators.forEach(o=>{try{o.stop()}catch{}});input.disconnect();nodes.forEach(n=>n.disconnect())};
}

export function createMixGraph(ctx:BaseAudioContext,destination:AudioNode,settings:AudioMix=defaultMix(),meter=false){
 const master=ctx.createGain(),limiter=ctx.createDynamicsCompressor(),analyser=meter?ctx.createAnalyser():undefined;
 limiter.threshold.value=-1;limiter.ratio.value=20;limiter.knee.value=0;limiter.attack.value=.001;limiter.release.value=.08;
 const output=ctx.createGain();output.connect(destination);
 const stereo=meter?{left:ctx.createAnalyser(),right:ctx.createAnalyser()}:undefined;
 if(analyser){analyser.fftSize=512;analyser.smoothingTimeConstant=.75;output.connect(analyser)}
 if(stereo){const splitter=ctx.createChannelSplitter(2);output.connect(splitter);for(const [index,node] of [stereo.left,stereo.right].entries()){node.fftSize=2048;node.smoothingTimeConstant=0;splitter.connect(node,index)}}
 const buses=Object.fromEntries(AUDIO_BUSES.map(k=>{const g=ctx.createGain();g.connect(master);return [k,g]})) as Record<AudioBus,GainNode>;
 let active:boolean|undefined;
 const apply=(s:AudioMix)=>{const t=ctx.currentTime;master.gain.setValueAtTime(s.master,t);for(const k of AUDIO_BUSES)buses[k].gain.setValueAtTime(s[k],t);
 if(active!==s.limiter){master.disconnect();limiter.disconnect();if(s.limiter){master.connect(limiter);limiter.connect(output)}else master.connect(output);active=s.limiter}};
 apply(settings);return {master,buses,output,analyser,stereo,apply};
}
export type MixGraph=ReturnType<typeof createMixGraph>;
