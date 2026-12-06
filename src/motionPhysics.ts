/** Stateless scalar physics in layer-local time, suitable for random-access rendering. */
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:number,d:number)=>Number.isFinite(n)?n:d;
/** Displacement from rest target. Frequency is undamped natural frequency (Hz). */
export function springDisplacement(seconds:number,displacement:number,velocity:number,frequency:number,damping:number):number{
 const t=Math.max(0,finite(seconds,0)),x=finite(displacement,0),v=finite(velocity,0),w=2*Math.PI*clamp(finite(frequency,1),.01,30),z=clamp(finite(damping,.4),0,4);
 if(t===0)return x;
 if(Math.abs(z-1)<1e-5)return Math.exp(-w*t)*(x+(v+w*x)*t);
 if(z<1){const d=w*Math.sqrt(1-z*z);return Math.exp(-z*w*t)*(x*Math.cos(d*t)+(v+z*w*x)/d*Math.sin(d*t))}
 const root=w*Math.sqrt(z*z-1),r1=-z*w+root,r2=-z*w-root,a=(v-r2*x)/(r1-r2),b=x-a;
 return a*Math.exp(r1*t)+b*Math.exp(r2*t);
}
/** Travel with exponential velocity decay; zero drag is constant velocity. */
export function inertiaDisplacement(seconds:number,velocity:number,drag:number):number{
 const t=Math.max(0,finite(seconds,0)),v=finite(velocity,0),k=clamp(finite(drag,1),0,30);
 return k<1e-6?v*t:-v*Math.expm1(-k*t)/k;
}
/** Positive axis is down. A floor is optional; collision times are solved analytically. */
export function gravityDisplacement(seconds:number,velocity:number,gravity:number,floor:number|undefined,restitution:number):number{
 let t=Math.max(0,finite(seconds,0));const v=finite(velocity,0),g=clamp(finite(gravity,980),0,10000),r=clamp(finite(restitution,.5),0,.95);
 if(floor===undefined)return v*t+.5*g*t*t;
 const h=Math.max(0,finite(floor,0));
 if(g<1e-8){if(v<=0)return v*t;const hit=h/v;return t<=hit?v*t:h-r*v*(t-hit)}
 const impact=Math.sqrt(v*v+2*g*h);
 // Rationalized root avoids cancellation for large positive initial velocities.
 const hit=v>=0?(impact+v>0?2*h/(impact+v):0):(impact-v)/g;
 if(t<=hit)return Math.min(h,v*t+.5*g*t*t);
 t-=hit;let speed=impact*r;
 for(let i=0;i<128&&speed>1e-4;i++){const flight=2*speed/g;if(t<flight)return Math.min(h,h-speed*t+.5*g*t*t);t-=flight;speed*=r}
 return h;
}
