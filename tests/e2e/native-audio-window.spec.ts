import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
let harness:string;
test.beforeAll(async()=>{const b=await build({entryPoints:['src/audio.ts'],bundle:true,format:'iife',globalName:'AudioHarness',write:false});harness=b.outputFiles[0].text});
test('windowed audio retains source trim, silence, fades and pan across window boundaries',async({page})=>{
 await page.route('**/audio-window-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html></html>'}));
 await page.goto('/audio-window-harness');await page.addScriptTag({content:harness});
 const result=await page.evaluate(async()=>{
  const {renderMixdown,renderMixdownWindow}=(window as any).AudioHarness;
  const rate=48000,ctx=new OfflineAudioContext(1,1,rate),source=ctx.createBuffer(1,rate*3,rate);
  const data=source.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=.2*Math.sin(i*Math.PI*2*440/rate);
  const layers=[{id:'a',start:6,duration:72,audioOffset:9,volume:.8,pan:-.2,fadeIn:12,fadeOut:12,audioKeys:[{frame:6,volume:.8,pan:-.4},{frame:60,volume:.4,pan:.5}]}];
  const buffers=new Map([['a',source]]);
  const whole=await renderMixdown(layers,buffers,30,90,rate);
  let diff=0,max=0,n=0;
  for(const [start,count] of [[0,24000],[24000,48000],[72000,72000]]){
   const mix=await renderMixdownWindow(layers,buffers,30,start,count,rate);
   for(let c=0;c<2;c++)for(let i=0;i<count;i++){const d=Math.abs(whole.getChannelData(c)[start+i]-mix.getChannelData(c)[i]);diff+=d;max=Math.max(max,d);n++;}
  }
  return {mean:diff/n,max};
 });
 expect(result.mean).toBeLessThan(.001);
 expect(result.max).toBeLessThan(.02);
});
