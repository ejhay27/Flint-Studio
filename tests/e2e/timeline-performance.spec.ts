import {test,expect} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';
import {writeFileSync} from 'node:fs';
test('bounded playback render-count fixture',async({page},testInfo)=>{
  await page.setViewportSize({width:1366,height:768});
  const layers=Array.from({length:100},(_,i)=>({...sceneMaskGlow.layers[0],id:`perf-${i}`,name:`Track ${i+1}`,visible:false,masks:[],effects:[],start:0,duration:300}));
  await page.goto(`/?project=${encodeScene({...sceneMaskGlow,layers:[]})}`);
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
  await page.locator('#projectOpen').setInputFiles({name:'Count.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...sceneMaskGlow,name:'Timeline count fixture',duration:10,layers}))});
  await expect(page.locator('.layer-count')).toHaveText('100 layers');
  const base=process.env.M6_BASE==='1';
  const read=()=>page.evaluate(base=>Number(base?(window as any).__timelineRenders:document.querySelector('.timeline-body')?.getAttribute('data-timeline-renders')),base);
  const before=await read(),rows=await page.locator('.track-row').count();
  const start=await page.locator('.time-readout').innerText();
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>page.locator('.time-readout').innerText()).not.toBe(start);
  await expect.poll(()=>page.locator('.time-readout').innerText()).toMatch(/00:0[1-9]:/);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const result={base,tracks:100,rows,before,after:await read(),timecode:await page.locator('.time-readout').innerText(),environment:'Chromium SwiftShader worker; render counts, not GPU/frame-rate benchmark'};
  writeFileSync(testInfo.outputPath('timeline-measurement.json'),JSON.stringify(result,null,2));
  console.log(result);
  if(!base){expect(result.after-result.before).toBe(0);expect(rows).toBeLessThan(20)}
});
