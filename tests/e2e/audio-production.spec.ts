import {test,expect} from '@playwright/test';import {build} from 'esbuild';
test('audio rack and bus gain reach offline mixdown, windowed effects remain bounded',async({page})=>{
 const b=await build({stdin:{contents:"export * from './src/audio';export * from './src/audioProduction';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'ProductionAudio',write:false});
 await page.route('**/production-audio',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto('/production-audio');await page.addScriptTag({content:b.outputFiles[0].text});
 const result=await page.evaluate(async()=>{const {renderMixdown,renderMixdownWindow,defaultRack,defaultMix}=(window as any).ProductionAudio,rate=48000,ctx=new OfflineAudioContext(1,1,rate),source=ctx.createBuffer(1,rate*3,rate);const d=source.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.1*Math.sin(i*2*Math.PI*100/rate);
 const l={id:'x',start:0,duration:90,audioBus:'music',volume:1},buffers=new Map([['x',source]]),mix={...defaultMix(),music:.5};const a=await renderMixdown([l],buffers,30,90,rate),b=await renderMixdown([l],buffers,30,90,rate,mix),eq=await renderMixdown([{...l,audioRack:{...defaultRack(),highpass:400}}],buffers,30,90,rate,mix);
 const rms=(a:AudioBuffer)=>Math.sqrt(a.getChannelData(0).slice(4800,48000).reduce((s,v)=>s+v*v,0)/43200);
 const wet={...l,audioRack:{...defaultRack(),reverb:.3,decay:.6}},win=await renderMixdownWindow([wet],buffers,30,48000,24000,rate,mix);
 return {ratio:rms(b)/rms(a),filtered:rms(eq)/rms(b),length:win.length,finite:win.getChannelData(0).every(Number.isFinite)}});
 expect(result.ratio).toBeCloseTo(.5,2);expect(result.filtered).toBeLessThan(.2);expect(result.length).toBe(24000);expect(result.finite).toBe(true);
});
