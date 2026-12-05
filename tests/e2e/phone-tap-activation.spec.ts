import {test,expect} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';

test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});

test('delayed trusted touch clicks activate phone transport once; mouse and keyboard remain native',async({page})=>{
  // Deterministically model a busy renderer delaying the compatibility click beyond
  // the old 700ms cutoff. Events remain genuine browser-generated touch events.
  await page.addInitScript(()=>{
    const now=Date.now.bind(Date);let elapsed=0;
    Date.now=()=>now()+elapsed;
    document.addEventListener('click',e=>{
      if(e.isTrusted&&e.detail>0&&(e as PointerEvent).pointerType==='touch')elapsed+=1200;
    },true);
  });
  await page.goto(`/?project=${encodeScene({...sceneMaskGlow,layers:[{...sceneMaskGlow.layers[0],effects:[],masks:[]}]})}`);
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
  await page.getByRole('button',{name:'Play',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pause',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Play',exact:true}).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await expect(page.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Browser',exact:true}).tap();
  await expect(page.getByRole('dialog',{name:'Browser',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close browser',exact:true}).tap();
  await expect(page.getByRole('dialog',{name:'Browser',exact:true})).not.toBeVisible();
});
