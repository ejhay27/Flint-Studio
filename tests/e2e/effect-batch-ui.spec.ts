import {test,expect,type Page} from '@playwright/test';
import {libraryScene} from './library-fixture';
import {encodeScene} from './scenes';
async function downloadJson(page:Page){
 const close=page.getByRole('dialog',{name:'Inspector',exact:true}).getByRole('button',{name:'Close inspector',exact:true});
 if(await close.isVisible())await close.click();
 await page.getByLabel('File actions',{exact:true}).click();
 const pending=page.waitForEvent('download');await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();
 const chunks:Buffer[]=[];for await(const c of await(await pending).createReadStream())chunks.push(c as Buffer);
 return JSON.parse(Buffer.concat(chunks).toString());
}
for(const[width,height]of [[390,844],[768,1024],[1366,768]]){
 test.describe(`${width}px second batch`,()=>{test.use({hasTouch:width<1200,isMobile:width<1200});test('new effects remain editable, keyed, saved and undoable through the real arrangement',async({page})=>{
  await page.setViewportSize({width,height});await page.goto('/?project='+encodeScene(libraryScene()));
  await page.getByRole('button',{name:'Select layer Color study',exact:true}).click();
  await page.getByRole('button',{name:width<700?'Inspector':'Properties',exact:true}).click();
  await page.getByRole('button',{name:/Browse effects/}).click();
  await page.getByRole('textbox',{name:'Search effects',exact:true}).fill('Duotone');
  await page.getByRole('button',{name:'Apply Duotone',exact:true}).click();
  await page.getByRole('button',{name:'View stack',exact:true}).click();
  const card=page.locator('.effect-card').filter({hasText:'Duotone'});const title=card.locator('.effect-card-title');await expect(title).toBeVisible();if(await title.getAttribute('aria-expanded')!=='true')await title.click();
  const row=card.locator('.effect-param').filter({hasText:'Amount'});
  await row.getByTitle('Keyframe this parameter',{exact:true}).click();
  await row.locator('input').fill('.9');
  let data=await downloadJson(page);expect(data.layers[0].effects[0].keys[0].params.amount).toBe(.9);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await downloadJson(page)).layers[0].effects[0].keys[0].params.amount).toBe(.65);
  await page.getByRole('button',{name:'Redo',exact:true}).click();data=await downloadJson(page);
  await page.goto('/?project='+encodeScene(data));await expect(page.locator('canvas.spatial-live')).toBeVisible();
  expect((await downloadJson(page)).layers[0].effects).toEqual(data.layers[0].effects);
 });});
}
