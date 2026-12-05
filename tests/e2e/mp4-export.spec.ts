import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {sceneMaskGlow,encodeScene} from './scenes';
test('offline H.264 export downloads a playable MP4 when the browser supports AVC',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/?project='+encodeScene({...sceneMaskGlow,name:'MP4 fixture',width:320,height:180,fps:30,duration:1}));
 await expect(page.locator('canvas.spatial-live')).toBeVisible();
 const supported=await page.evaluate(async()=>{
  const VE=(window as any).VideoEncoder;if(!VE)return false;
  try{return (await VE.isConfigSupported({codec:'avc1.42E01F',width:320,height:180,bitrate:1000000,framerate:30,latencyMode:'realtime',avc:{format:'avc'}})).supported}catch{return false}
 });
 test.skip(!supported,'AVC WebCodecs encoder unavailable on this browser build');
 await page.getByRole('button',{name:/Export/i}).click();
 const numbers=page.locator('.render-settings input[type="number"]');
 await numbers.nth(2).fill('3');await numbers.nth(3).fill('8');
 const pending=page.waitForEvent('download',{timeout:120000});
 await page.getByRole('button',{name:'MP4 (H.264 / AAC)',exact:true}).click();
 const download=await pending;expect(download.suggestedFilename()).toMatch(/\.mp4$/);
 const path=test.info().outputPath('export.mp4');await download.saveAs(path);
 const data=readFileSync(path);
 expect(data.subarray(4,8).toString()).toBe('ftyp');
 const info=await page.evaluate(async base64=>{
  const raw=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([raw],{type:'video/mp4'}));
  const v=document.createElement('video');v.muted=true;v.preload='auto';
  try{
   await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('MP4 metadata timeout')),15000);v.onloadeddata=()=>{clearTimeout(timer);resolve()};v.onerror=()=>{clearTimeout(timer);reject(new Error('MP4 could not decode'))};v.src=url});
   return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,decoded:v.readyState>=2};
  }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
 },data.toString('base64'));
 expect(info.width).toBe(320);expect(info.height).toBe(180);expect(info.duration).toBeCloseTo(.2,1);expect(info.decoded).toBe(true);
});
