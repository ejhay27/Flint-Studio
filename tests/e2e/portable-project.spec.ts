import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>';
async function savedMedia(page:Page){
  return page.evaluate(async()=>{
    const entries=await new Promise<any[]>((resolve,reject)=>{
      const req=indexedDB.open('flint-library',1);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const db=req.result;const q=db.transaction('jobs').objectStore('jobs').getAll();q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>{db.close();reject(q.error)}};
    });
    const src=entries[0]?.document.layers[0]?.src;
    if(!src)return '';
    try{const response=await fetch(src);return response.ok?await response.text():''}catch{return ''}
  });
}
test('imported media survives reload and portable project opens in an independent browser context',async({page,browser})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'New project',exact:true}).click();
  await page.getByRole('dialog',{name:'New project',exact:true}).getByLabel('Name',{exact:true}).fill('Portable test');
  await page.getByRole('button',{name:'Create project',exact:true}).click();
  await page.locator('input[type=file][multiple]').setInputFiles({name:'red.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
  await expect(page.locator('.clip-block')).toHaveCount(1);
  await expect.poll(()=>savedMedia(page)).toBe(svg);
  await page.getByRole('button',{name:'Back to projects',exact:true}).click();
  await page.reload();
  await page.getByRole('button',{name:'Open Portable test',exact:true}).click();
  await expect.poll(()=>savedMedia(page)).toBe(svg);
  await page.getByRole('button',{name:/Export/i}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Portable project (with media)',exact:true}).click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('Portable test.flintpack');
  const filePath=test.info().outputPath('project.flintpack');
  await file.saveAs(filePath);
  const context=await browser.newContext();
  try{
    const fresh=await context.newPage();
    await fresh.goto(new URL('/',page.url()).href);
    await expect(fresh.getByRole('button',{name:'New project',exact:true})).toBeEnabled();
    await fresh.getByLabel('Open project file',{exact:true}).setInputFiles({name:'project.flintpack',mimeType:'application/octet-stream',buffer:readFileSync(filePath)});
    await expect(fresh.locator('.clip-block')).toHaveCount(1);
    await expect.poll(()=>savedMedia(fresh)).toBe(svg);
    await expect(fresh.getByRole('button',{name:/missing media/})).toHaveCount(0);
  }finally{await context.close()}
});
