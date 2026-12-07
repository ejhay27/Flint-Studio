import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
test('full and windowed Web Audio export retain short gain keys and stereo pan',async({page})=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),sourcefile:'audio-audit.ts',loader:'ts',contents:`
 import {renderMixdown,renderMixdownWindow} from './src/audio';
 (globalThis as any).auditAudio=async()=>{
  const sr=48000,ctx=new OfflineAudioContext(2,sr,sr),buffer=ctx.createBuffer(1,sr*2,sr),pcm=buffer.getChannelData(0);
  for(let i=0;i<pcm.length;i++)pcm[i]=.45*Math.sin(i*2*Math.PI*440/sr);
  const layer={id:'a',start:0,duration:60,fadeIn:6,fadeOut:7,audioKeys:[{frame:0,volume:1,pan:-1},{frame:30,volume:.1},{frame:30.5,volume:1},{frame:60,volume:.8,pan:1}]};
  const buffers=new Map([['a',buffer]]),full=await renderMixdown([layer],buffers,30,60,sr),split=17317;
  const first=await renderMixdownWindow([layer],buffers,30,0,split,sr),second=await renderMixdownWindow([layer],buffers,30,split,full.length-split,sr);
  let max=0,rms=0;
  for(let c=0;c<2;c++){const a=full.getChannelData(c),b=first.getChannelData(c),d=second.getChannelData(c);for(let i=0;i<a.length;i++){const delta=a[i]-(i<split?b[i]:d[i-split]);max=Math.max(max,Math.abs(delta));rms+=delta*delta}}
  return {max,rms:Math.sqrt(rms/(full.length*2)),samples:full.length,channels:full.numberOfChannels};
 };
 `},bundle:true,platform:'browser',format:'iife',write:false});
 await page.route('**/audio-audit-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Audio audit</title>'}));
 await page.goto('/audio-audit-fixture');await page.addScriptTag({content:bundle.outputFiles[0].text});
 const r=await page.evaluate(()=> (window as any).auditAudio());expect(r.samples).toBe(96000);expect(r.channels).toBe(2);expect(r.rms).toBeLessThan(.001);expect(r.max).toBeLessThan(.01);
});
