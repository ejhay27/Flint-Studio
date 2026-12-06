/** Baked audio analysis: compact 20 Hz source-time frames, independent of playback. */
export const ANALYSIS_RATE=20,BANDS=24,WAVE=48,STRIDE=BANDS+WAVE,MAX_SECONDS=120;
export type SpectrumData={rate:20;count:number;data:string};
export type Visualizer={sourceId:string;mode:'bars'|'waveform'|'radial'|'ring';color:string;endColor:string;gain:number;count:number;thickness:number;mirror:boolean;smoothing:number};
export type FrequencySync={sourceId:string;band:'bass'|'mid'|'treble'|'all';target:'scale'|'opacity'|'rotation';amount:number;smoothing:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const number=(n:unknown,d:number,a:number,b:number)=>clamp(typeof n==='number'&&Number.isFinite(n)?n:d,a,b);
const color=(n:unknown,d:string)=>typeof n==='string'&&/^#[0-9a-f]{6}$/i.test(n)?n:d;
export function normalizeVisualizer(v:unknown):Visualizer|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<Visualizer>;if(typeof p.sourceId!=='string'||!p.sourceId)return;
 return {sourceId:p.sourceId,mode:p.mode==='waveform'||p.mode==='radial'||p.mode==='ring'?p.mode:'bars',color:color(p.color,'#e8ecf5'),endColor:color(p.endColor,'#8fa7d3'),gain:number(p.gain,1,0,5),count:Math.round(number(p.count,24,8,48)),thickness:number(p.thickness,3,.5,16),mirror:!!p.mirror,smoothing:number(p.smoothing,.3,0,1)};
}
export function normalizeFrequencySync(v:unknown):FrequencySync|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<FrequencySync>;if(typeof p.sourceId!=='string'||!p.sourceId)return;
 return {sourceId:p.sourceId,band:p.band==='mid'||p.band==='treble'||p.band==='all'?p.band:'bass',target:p.target==='rotation'||p.target==='opacity'?p.target:'scale',amount:number(p.amount,.3,0,2),smoothing:number(p.smoothing,.3,0,1)};
}
export function normalizeSpectrum(v:unknown):SpectrumData|undefined{
 if(!v||typeof v!=='object')return;const p=v as Partial<SpectrumData>;
 if(p.rate!==20||!Number.isInteger(p.count)||p.count!<1||p.count!>MAX_SECONDS*ANALYSIS_RATE||typeof p.data!=='string'||p.data.length!==Math.ceil(p.count!*STRIDE/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(p.data))return;
 return {rate:20,count:p.count!,data:p.data};
}
type AudioInput={sampleRate:number;length:number;numberOfChannels:number;getChannelData:(i:number)=>Float32Array};
const N=1024;
function fft(re:Float64Array,im:Float64Array){
 for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let len=2;len<=N;len*=2){const a=-2*Math.PI/len,cs=Math.cos(a),sn=Math.sin(a);for(let i=0;i<N;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,r=re[v]*wr-im[v]*wi,m=re[v]*wi+im[v]*wr;re[v]=re[u]-r;im[v]=im[u]-m;re[u]+=r;im[u]+=m;const q=wr*cs-wi*sn;wi=wr*sn+wi*cs;wr=q}}}
}
export async function analyzeSpectrum(buffer:AudioInput,onProgress?:(fraction:number)=>void):Promise<SpectrumData>{
 if(buffer.sampleRate<8000||buffer.numberOfChannels<1||buffer.length<1)throw Error('Audio source is invalid.');
 const duration=buffer.length/buffer.sampleRate;if(duration>MAX_SECONDS+.001)throw Error('Spectrum analysis supports audio sources up to 120 seconds.');
 const count=Math.min(MAX_SECONDS*ANALYSIS_RATE,Math.max(1,Math.ceil(duration*ANALYSIS_RATE))),out=new Uint8Array(count*STRIDE),re=new Float64Array(N),im=new Float64Array(N),window=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1))),channels=Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>buffer.getChannelData(i));
 // Use the RMS of channels for the spectrum, avoiding cancellation of stereo signals.
 const powers=new Float64Array(N/2),bins=Array.from({length:BANDS+1},(_,i)=>60*Math.pow(Math.min(14000,buffer.sampleRate*.48)/60,i/BANDS)/(buffer.sampleRate/N));
 for(let f=0;f<count;f++){
 const center=Math.round(f/ANALYSIS_RATE*buffer.sampleRate),base=f*STRIDE;powers.fill(0);
 for(const ch of channels){im.fill(0);for(let i=0;i<N;i++){const s=ch[center+i-N/2]||0;re[i]=s*window[i]}fft(re,im);for(let i=0;i<N/2;i++)powers[i]+=(re[i]*re[i]+im[i]*im[i])/channels.length}
 for(let i=0;i<BANDS;i++){const lo=Math.max(1,Math.floor(bins[i])),hi=Math.min(N/2,Math.max(lo+1,Math.ceil(bins[i+1])));let peak=0;for(let k=lo;k<hi;k++)peak=Math.max(peak,Math.sqrt(powers[k])*4/N);out[base+i]=Math.round(clamp((20*Math.log10(Math.max(1e-8,peak))+60)/60,0,1)*255)}
 for(let i=0;i<WAVE;i++){const at=center+Math.round((i/(WAVE-1)-.5)*N),v=channels.reduce((s,ch)=>s+(ch[at]||0),0)/channels.length;out[base+BANDS+i]=Math.round(clamp(v*.5+.5,0,1)*255)}
 if(f%40===0){onProgress?.(f/count);await new Promise<void>(r=>setTimeout(r,0))}
 }
 let binary='';for(let i=0;i<out.length;i+=8192)binary+=String.fromCharCode(...out.subarray(i,i+8192));onProgress?.(1);return {rate:20,count,data:btoa(binary)};
}
const decoded=new WeakMap<SpectrumData,Uint8Array>();
function bytes(p:SpectrumData){let b=decoded.get(p);if(b)return b;try{const s=atob(p.data);if(s.length!==p.count*STRIDE)return; b=Uint8Array.from(s,c=>c.charCodeAt(0));decoded.set(p,b);return b}catch{return}}
export function spectrumAt(p:SpectrumData|undefined,seconds:number,smoothing=0){
 const bands=new Float32Array(BANDS),wave=new Float32Array(WAVE);
 if(!p||!Number.isFinite(seconds)||seconds<0||seconds>=p.count/p.rate)return {bands,wave};const b=bytes(p);if(!b)return{bands,wave};
 const at=seconds*p.rate,read=(index:number)=>{const t=clamp(at,0,p.count-1),a=Math.floor(t),z=Math.min(p.count-1,a+1);return (b[a*STRIDE+index]*(1-(t-a))+b[z*STRIDE+index]*(t-a))/255};
 const radius=Math.round(clamp(smoothing,0,1)*5);
 for(let i=0;i<BANDS;i++){let sum=read(i),weight=1;for(let j=1;j<=radius;j++){const k=Math.max(0,Math.floor(at)-j),v=1-j/(radius+1);sum+=b[k*STRIDE+i]/255*v;weight+=v}bands[i]=sum/weight}
 for(let i=0;i<WAVE;i++)wave[i]=read(BANDS+i)*2-1;return{bands,wave};
}
export function bandEnergy(b:Float32Array,band:FrequencySync['band']){const [lo,hi]=band==='bass'?[0,6]:band==='mid'?[6,15]:band==='treble'?[15,BANDS]:[0,BANDS];let sum=0;for(let i=lo;i<hi;i++)sum+=b[i]*b[i];return Math.sqrt(sum/(hi-lo))}
export function spectrumTime(source:{start:number;duration:number;audioOffset?:number;muted?:boolean;visible?:boolean},frame:number,fps:number){return source.muted||source.visible===false||frame<source.start||frame>=source.start+source.duration?-1:(frame-source.start+(source.audioOffset||0))/fps}
export function paintVisualizer(ctx:CanvasRenderingContext2D,p:Visualizer,s:{bands:Float32Array;wave:Float32Array},w:number,h:number){
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';const g=ctx.createLinearGradient(-w/2,-h/2,w/2,h/2);g.addColorStop(0,p.color);g.addColorStop(1,p.endColor);ctx.strokeStyle=g;ctx.fillStyle=g;ctx.lineWidth=Math.max(.5,p.thickness*w/512);
 const count=p.count,band=(i:number)=>clamp(s.bands[Math.min(BANDS-1,Math.floor(i/count*BANDS))]*p.gain,0,1);
 if(p.mode==='waveform'){ctx.beginPath();for(let i=0;i<WAVE;i++){const x=(i/(WAVE-1)-.5)*w*.9,y=-clamp(s.wave[i]*p.gain,-1,1)*h*.42;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
 else if(p.mode==='bars'){const step=w*.9/count;for(let i=0;i<count;i++){const x=-w*.45+(i+.5)*step,b=band(i)*h*.82;ctx.fillRect(x-step*.35,p.mirror?-b/2:h*.41-b,step*.7,b)}}
 else{const r=Math.min(w,h)*.2,span=Math.min(w,h)*.26;if(p.mode==='ring'){ctx.beginPath();for(let i=0;i<=count;i++){const a=i/count*Math.PI*2-Math.PI/2,d=r+span*band(i%count);i?ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d):ctx.moveTo(Math.cos(a)*d,Math.sin(a)*d)}ctx.closePath();ctx.stroke()}else for(let i=0;i<count;i++){const a=i/count*Math.PI*2-Math.PI/2,d=r+span*band(i);ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d);ctx.stroke()}}
 ctx.restore();
}
