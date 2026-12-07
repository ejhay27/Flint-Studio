export type ParticleSprite='circle'|'soft'|'star'|'square'|'streak';
export type ParticleValues={speed:number;gravity:number;wind:number;turbulence:number;attraction:number;size:number;endSize:number;opacity:number;spread:number};
export type ParticleKey=ParticleValues&{time:number};
export type ParticleEmitter=ParticleValues&{enabled:boolean;shape:'point'|'box'|'sphere'|'ring';sprite:ParticleSprite;blend:'normal'|'add';rate:number;burst:number;life:number;lifeVariation:number;maxCount:number;radius:number;direction:number;seed:number;color:string;endColor:string;trails:number;trailLength:number;targetX:number;targetY:number;targetZ:number;keys:ParticleKey[];easing:'linear'|'smooth'|'hold'};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const num=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?n:d;
const hex=(n:unknown,d:string)=>typeof n==='string'&&/^#[0-9a-f]{6}$/i.test(n)?n:d;
export const defaultEmitter=():ParticleEmitter=>({enabled:true,shape:'point',sprite:'circle',blend:'add',rate:60,burst:0,life:3,lifeVariation:.25,maxCount:300,radius:35,direction:90,seed:1,color:'#ffdb9b',endColor:'#ff7138',speed:100,gravity:80,wind:0,turbulence:10,attraction:0,size:8,endSize:2,opacity:1,spread:45,trails:0,trailLength:.2,targetX:0,targetY:0,targetZ:0,keys:[],easing:'smooth'});
const bounds:Record<keyof ParticleValues,[number,number]>={speed:[0,3000],gravity:[-3000,3000],wind:[-3000,3000],turbulence:[0,500],attraction:[-500,500],size:[.1,150],endSize:[.1,150],opacity:[0,1],spread:[0,180]};
function values(p:Partial<ParticleValues>,base:ParticleValues):ParticleValues{return Object.fromEntries(Object.entries(bounds).map(([k,[lo,hi]])=>[k,clamp(num(p[k as keyof ParticleValues],base[k as keyof ParticleValues]),lo,hi)])) as ParticleValues}
export function normalizeEmitter(v:unknown):ParticleEmitter|undefined{
 if(!v||typeof v!=='object')return undefined;const p=v as Partial<ParticleEmitter>,d=defaultEmitter(),base=values(p,d),keys=new Map<number,ParticleKey>();
 if(Array.isArray(p.keys))for(const k of p.keys.slice(0,120))if(k&&Number.isFinite(k.time)&&k.time>=0&&k.time<=36000)keys.set(k.time,{time:k.time,...values(k,base)});
 return {...d,...base,enabled:p.enabled!==false,shape:p.shape==='box'||p.shape==='sphere'||p.shape==='ring'?p.shape:'point',sprite:p.sprite==='soft'||p.sprite==='star'||p.sprite==='square'||p.sprite==='streak'?p.sprite:'circle',blend:p.blend==='normal'?'normal':'add',rate:clamp(num(p.rate,60),0,600),burst:Math.round(clamp(num(p.burst,0),0,2000)),life:clamp(num(p.life,3),.05,20),lifeVariation:clamp(num(p.lifeVariation,.25),0,.9),maxCount:Math.round(clamp(num(p.maxCount,300),1,2000)),radius:clamp(num(p.radius,35),0,3000),direction:clamp(num(p.direction,90),-36000,36000),seed:Math.round(clamp(num(p.seed,1),0,1e9)),color:hex(p.color,d.color),endColor:hex(p.endColor,d.endColor),trails:Math.round(clamp(num(p.trails,0),0,6)),trailLength:clamp(num(p.trailLength,.2),.01,2),targetX:clamp(num(p.targetX,0),-5000,5000),targetY:clamp(num(p.targetY,0),-5000,5000),targetZ:clamp(num(p.targetZ,0),-5000,5000),keys:[...keys.values()].sort((a,b)=>a.time-b.time),easing:p.easing==='linear'||p.easing==='hold'?p.easing:'smooth'};
}
export function particleAt(p:ParticleEmitter,time:number):ParticleValues{
 const k=p.keys;if(!k.length)return values(p,p);if(time<=k[0].time)return values(k[0],p);if(time>=k[k.length-1].time)return values(k[k.length-1],p);
 let i=0;while(i<k.length-2&&time>=k[i+1].time)i++;const a=k[i],b=k[i+1],t=(time-a.time)/(b.time-a.time),u=p.easing==='hold'?0:p.easing==='smooth'?t*t*(3-2*t):t;
 return values(Object.fromEntries(Object.keys(bounds).map(q=>{const key=q as keyof ParticleValues;return [key,a[key]+(b[key]-a[key])*u]})),p);
}
export function keyParticle(p:ParticleEmitter,time:number,patch:Partial<ParticleValues>):ParticleEmitter{
 if(!Number.isFinite(time)||time<0)throw Error('Seek inside the emitter clip.');if(p.keys.length>=120&&!p.keys.some(k=>k.time===time))throw Error('Maximum 120 emitter keys.');
 return {...p,keys:[...p.keys.filter(k=>k.time!==time),{time,...values({...particleAt(p,time),...patch},p)}].sort((a,b)=>a.time-b.time)};
}
function random(seed:number,id:number,channel:number){let n=(seed^Math.imul(id+1,0x9e3779b1)^Math.imul(channel+1,0x85ebca6b))>>>0;n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296}
export type Particle={id:number;x:number;y:number;z:number;size:number;alpha:number;age:number;trail:boolean};
export function sampleParticles(p:ParticleEmitter,time:number,budget=2000):Particle[]{
 if(!p.enabled||!Number.isFinite(time)||time<0)return [];const cap=Math.max(0,Math.min(p.maxCount,Math.floor(budget),2000)),result:Particle[]=[];if(!cap)return result;
 const liveCap=Math.max(1,Math.floor(cap/(p.trails+1))),maxAge=p.life*(1+p.lifeVariation),first=Math.max(0,Math.ceil((time-maxAge)*p.rate)),last=Math.floor(time*p.rate),births:{id:number;birth:number}[]=[];
 if(p.rate>0)for(let i=last;i>=first&&births.length<liveCap;i--)births.push({id:i,birth:i/p.rate});
 if(time<=maxAge)for(let i=0;i<Math.min(p.burst,liveCap-births.length);i++)births.push({id:-1-i,birth:0});
 for(const {id,birth} of births){const r=(c:number)=>random(p.seed,id,c),life=p.life*(1+(r(0)*2-1)*p.lifeVariation),age=time-birth;if(age<0||age>=life)continue;const v=particleAt(p,birth),theta=(p.direction+(r(1)*2-1)*v.spread)*Math.PI/180,az=r(2)*2*Math.PI,rad=p.shape==='ring'?p.radius:p.radius*Math.cbrt(r(3)),dz=r(4)*2-1;
 let ox=0,oy=0,oz=0;if(p.shape==='box'){ox=(r(5)*2-1)*p.radius;oy=(r(6)*2-1)*p.radius;oz=(r(7)*2-1)*p.radius}else if(p.shape==='sphere'){ox=Math.cos(az)*Math.sqrt(1-dz*dz)*rad;oy=Math.sin(az)*Math.sqrt(1-dz*dz)*rad;oz=dz*rad}else if(p.shape==='ring'){ox=Math.cos(az)*rad;oy=Math.sin(az)*rad}
 const speed=v.speed*(.65+.7*r(8)),vx=Math.cos(theta)*speed,vy=Math.sin(theta)*speed,vz=(r(9)-.5)*speed*.35,phase=r(10)*Math.PI*2;
 const dx=p.targetX-ox,dy=p.targetY-oy,dzt=p.targetZ-oz,len=Math.max(1,Math.hypot(dx,dy,dzt)),ax=dx/len*v.attraction,ay=dy/len*v.attraction,azt=dzt/len*v.attraction;
 for(let j=0;j<=p.trails&&result.length<cap;j++){const a=age-j*p.trailLength/Math.max(1,p.trails);if(a<0)continue;const u=clamp(a/life,0,1),noise=v.turbulence*(Math.sin(phase+a*4)-Math.sin(phase)),alpha=v.opacity*Math.min(1,a*12)*(1-u)*(j===0?1:.55*(1-j/(p.trails+1)));if(alpha<=0)continue;
 result.push({id,x:ox+vx*a+.5*(v.wind+ax)*a*a+noise,y:oy+vy*a+.5*(ay-v.gravity)*a*a+v.turbulence*(Math.cos(phase+a*3)-Math.cos(phase)),z:oz+vz*a+.5*azt*a*a,size:(v.size+(v.endSize-v.size)*u)*(j?Math.max(.15,1-j/(p.trails+1)):1),alpha,age:u,trail:j>0});}
 }
 return result;
}
export const PARTICLE_PRESETS=['sparks','snow','rain','smoke','confetti','fireflies','orbit'] as const;
export type ParticlePreset=typeof PARTICLE_PRESETS[number];
export function particlePreset(name:ParticlePreset):ParticleEmitter{
 const d=defaultEmitter();const presets:Record<ParticlePreset,Partial<ParticleEmitter>>={
 sparks:{sprite:'star',rate:90,life:1.4,speed:260,gravity:180,spread:65,trails:3,trailLength:.13,color:'#fff3aa',endColor:'#ff6128'},
 snow:{shape:'box',radius:400,sprite:'soft',blend:'normal',rate:60,life:9,direction:-90,speed:45,gravity:4,wind:12,turbulence:16,size:7,endSize:6,color:'#ffffff',endColor:'#d6e9ff'},
 rain:{shape:'box',radius:500,sprite:'streak',blend:'normal',rate:200,life:2,direction:-90,speed:600,gravity:120,size:16,endSize:12,color:'#a3caef',endColor:'#d6e7fa'},
 smoke:{sprite:'soft',blend:'normal',rate:38,life:5,speed:42,gravity:-9,spread:30,turbulence:28,size:14,endSize:80,opacity:.38,color:'#b9bec6',endColor:'#5c626b'},
 confetti:{sprite:'square',blend:'normal',shape:'sphere',radius:30,burst:160,rate:0,life:4,speed:300,gravity:110,spread:180,size:11,endSize:6,color:'#fb9e64',endColor:'#8caeff'},
 fireflies:{shape:'sphere',radius:250,sprite:'soft',rate:20,life:9,speed:18,gravity:0,turbulence:35,size:10,endSize:4,color:'#e5ff9c',endColor:'#ffee89'},
 orbit:{shape:'ring',radius:160,sprite:'circle',rate:45,life:3,speed:100,gravity:0,attraction:120,spread:180,trails:4,trailLength:.25,color:'#80d4ff',endColor:'#b484ff'}
 };return normalizeEmitter({...d,...presets[name]})!;
}
