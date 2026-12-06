import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
test('sound design rack processes real PCM with finite echoes and envelope gating',async({page})=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),sourcefile:'sound-audit.ts',loader:'ts',contents:`
 import {connectRack} from './src/audioProductionGraph';
 import {defaultRack} from './src/audioProduction';
 (globalThis as any).auditSound=async()=>{
  const sr=48000;
  const render=async(rack:any,fill:(pcm:Float32Array)=>void)=>{
   const ctx=new OfflineAudioContext(2,sr,sr),b=ctx.createBuffer(1,sr,sr);fill(b.getChannelData(0));
   const source=ctx.createBufferSource(),input=ctx.createGain();source.buffer=b;source.connect(input);connectRack(ctx,input,ctx.destination,{...defaultRack(),...rack});source.start(0);
   return (await ctx.startRendering()).getChannelData(0);
  };
  const impulse=await render({delayMix:.5,delayMs:100,delayFeedback:.5},pcm=>pcm[0]=1);
  const peak=(a:Float32Array,at:number)=>{let v=0;for(let i=Math.max(0,at-3);i<Math.min(a.length,at+4);i++)v=Math.max(v,Math.abs(a[i]));return v};
  const echo=[0,4800,9600,14400,19200].map(i=>peak(impulse,i));
  let tail=0;for(let i=20000;i<impulse.length;i++)tail=Math.max(tail,Math.abs(impulse[i]));
  const sine=(pcm:Float32Array)=>{for(let i=0;i<pcm.length;i++)pcm[i]=(i<sr/2?.001:.4)*Math.sin(2*Math.PI*440*i/sr)};
  const gate=await render({gate:true,gateThreshold:-30,gateRange:40,gateResponse:10},sine),dry=await render({},sine);
  const rms=(a:Float32Array,lo:number,hi:number)=>{let sum=0;for(let i=lo;i<hi;i++)sum+=a[i]*a[i];return Math.sqrt(sum/(hi-lo))};
  const processed=await render({chorusMix:.3,driveMix:.4,driveDb:12,reverb:.2,preDelay:30,damping:4000},sine);
  return {echo,tail,quietRatio:rms(gate,12000,20000)/rms(dry,12000,20000),loudRatio:rms(gate,36000,44000)/rms(dry,36000,44000),finite:processed.every(Number.isFinite),changed:processed.some((v,i)=>Math.abs(v-dry[i])>.01)};
 };
 `},bundle:true,platform:'browser',format:'iife',write:false});
 await page.route('**/sound-audit-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Sound design audit</title>'}));
 await page.goto('/sound-audit-fixture');await page.addScriptTag({content:bundle.outputFiles[0].text});
 const r=await page.evaluate(()=>(window as any).auditSound());
 expect(r.echo[0]).toBeCloseTo(.5,2);expect(r.echo[1]).toBeGreaterThan(.2);
 for(let i=2;i<r.echo.length;i++)expect(r.echo[i]).toBeCloseTo(r.echo[i-1]*.5,2);
 expect(r.tail).toBeLessThan(.0001);expect(r.quietRatio).toBeLessThan(.05);expect(r.loudRatio).toBeGreaterThan(.9);
 expect(r.finite).toBe(true);expect(r.changed).toBe(true);
});
