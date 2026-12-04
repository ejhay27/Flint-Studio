import {test,expect} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';

test('saving from inside a nested composition keeps the root and edited children',async({page})=>{
  const scene={...sceneMaskGlow,name:'Nested library test',layers:[{...sceneMaskGlow.layers[0],kind:'comp',name:'Inner scene',compLayers:[{...sceneMaskGlow.layers[0],id:'inside',name:'Inside'}]}]};
  await page.goto(`/?project=${encodeScene(scene)}`);
  await page.locator('.track-name').first().click();await page.getByRole('button',{name:'Edit contents',exact:true}).click();
  await page.locator('.track-name').first().click();await page.locator('.inspector-title input').fill('Edited child');
  await page.getByRole('button',{name:'Back to projects',exact:true}).click();await expect(page.locator('.library-home')).toBeVisible();
  await page.getByRole('button',{name:'Open Nested library test',exact:true}).click();await expect(page.locator('.track-title').first()).toHaveText('Inner scene');
  await page.locator('.track-name').first().click();await page.getByRole('button',{name:'Edit contents',exact:true}).click();
  await expect(page.locator('.track-title').first()).toHaveText('Edited child');
});

test('a missing source can be relinked without adding source fields to unrelated layers',async({page})=>{
  const scene={...sceneMaskGlow,name:'Missing source test',layers:[{...sceneMaskGlow.layers[0],kind:'image',name:'Empty source',masks:[],effects:[]},{...sceneMaskGlow.layers[0],id:'shape',name:'Untouched shape'}]};
  await page.goto(`/?project=${encodeScene(scene)}`);
  await page.getByRole('button',{name:'1 missing media',exact:true}).click();
  await page.getByLabel('Relink Empty source',{exact:true}).setInputFiles({name:'square.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>')});
  await expect(page.getByRole('button',{name:'1 missing media',exact:true})).toHaveCount(0);
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Save',exact:true}).click();
  const stream=await(await download).createReadStream(),chunks:Buffer[]=[];
  for await(const chunk of stream)chunks.push(chunk as Buffer);
  const doc=JSON.parse(Buffer.concat(chunks).toString());
  expect(doc.layers[0].src).toMatch(/^blob:/);expect(doc.layers[1].src).toBeUndefined();
});

test('an asynchronously decoded image produces a real content thumbnail without seeking',async({page})=>{
  const src='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#ff0000"/></svg>').toString('base64');
  const scene={...sceneMaskGlow,name:'Real thumbnail',layers:[{...sceneMaskGlow.layers[0],kind:'image',src,masks:[],effects:[]}]};
  await page.goto(`/?project=${encodeScene(scene)}`);
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await page.getByRole('button',{name:'Back to projects',exact:true}).click();
  const image=page.locator('.library-thumbnail img');await expect(image).toBeVisible();
  const pixel=await image.evaluate((el:HTMLImageElement)=>{const c=document.createElement('canvas');c.width=el.naturalWidth;c.height=el.naturalHeight;const g=c.getContext('2d')!;g.drawImage(el,0,0);return [...g.getImageData(c.width/2,c.height/2,1,1).data]});
  expect(pixel[0]).toBeGreaterThan(100);expect(pixel[1]).toBeLessThan(30);
});
