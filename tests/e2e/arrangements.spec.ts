import {test,expect,type Page} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';
const scene={...sceneMaskGlow,layers:[{...sceneMaskGlow.layers[0],masks:[],effects:[],duration:90}]};
async function boot(page:Page,width=1366,height=768){
  await page.setViewportSize({width,height});await page.goto(`/?project=${encodeScene(scene)}`);
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}
async function drag(page:Page,name:string,dx:number,dy:number){
  const box=(await page.getByRole('separator',{name}).boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+dx,box.y+box.height/2+dy,{steps:5});await page.mouse.up();
}
for(const [width,height] of [[768,1024],[1024,768],[1366,768],[1280,720]])test(`arrangement bounds and real dividers at ${width}x${height}`,async({page})=>{
  await boot(page,width,height);
  const portrait=width===768;
  await expect(page.locator('.app')).toHaveAttribute('data-arrangement',portrait?'portrait':width<1200?'tablet':'desktop');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const browser=page.locator('#browser-panel'),before=(await browser.boundingBox())!;
  if(portrait)expect((await browser.locator('.asset-list').boundingBox())!.height).toBeGreaterThanOrEqual(34);
  await drag(page,'Resize browser',portrait?0:40,portrait?-30:0);
  const after=(await browser.boundingBox())!;
  expect(portrait?after.height-before.height:after.width-before.width).toBeGreaterThan(20);
  const timeline=page.locator('.timeline-panel'),h=(await timeline.boundingBox())!.height;
  await drag(page,'Resize timeline',0,-40);
  expect((await timeline.boundingBox())!.height).toBeGreaterThan(h+20);
  const board=(await page.locator('.preview-board').boundingBox())!;
  expect(board.width/board.height).toBeCloseTo(16/9,1);expect(board.height).toBeGreaterThan(80);
  await page.getByRole('button',{name:'Inspector',exact:true}).click();
  await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await expect(page.getByLabel('Scale',{exact:true})).toBeVisible();
  const sep=page.getByRole('separator',{name:'Resize inspector'});
  await sep.focus();const val=Number(await sep.getAttribute('aria-valuenow'));
  await page.keyboard.press(portrait?'ArrowUp':'ArrowLeft');
  expect(Number(await sep.getAttribute('aria-valuenow'))).toBeGreaterThan(val);
  await page.getByRole('button',{name:'Close inspector',exact:true}).click();
  await page.getByRole('button',{name:'Inspector',exact:true}).click();
  await expect(page.locator('#inspector-panel')).toBeVisible();
  await expect(page.locator('.clip-block')).toHaveCount(1);
  if(portrait){
    await page.getByRole('separator',{name:'Resize timeline'}).focus();await page.keyboard.press('End');
    await page.getByRole('separator',{name:'Resize inspector'}).focus();await page.keyboard.press('End');
    expect((await page.locator('.preview-board').boundingBox())!.height).toBeGreaterThan(80);
  }
});

for(const preset of ['Essentials','Studio','Motion'])test(`${preset} persists and preserves all editing families`,async({page})=>{
  await boot(page);
  await page.getByLabel('Workspace preset',{exact:true}).selectOption(preset);
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await page.reload();await page.getByRole('button',{name:`Open ${scene.name}`,exact:true}).click();
  await expect(page.locator('.app')).toHaveAttribute('data-preset',preset);
  await expect(page.getByLabel('Workspace preset')).toHaveValue(preset);
  const browser=page.getByRole('button',{name:'Browser',exact:true});
  if(await browser.getAttribute('aria-expanded')==='false')await browser.click();
  for(const name of ['Project','Effects','Fonts','Transitions','Assets']){
    await page.locator('.tabs').getByRole('button',{name,exact:true}).click();
    await expect(page.locator('.tabs').getByRole('button',{name,exact:true})).toHaveClass('active');
  }
  await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByLabel('Scale',{exact:true}).fill('1.2');
  await page.getByRole('button',{name:'Add keyframe at playhead',exact:true}).click();
  await page.getByRole('button',{name:'Graph editor',exact:true}).click();
  await expect(page.locator('.interactive-curve')).toBeVisible();
  await page.locator('.graph-controls select').first().selectOption('scale');
  await page.getByRole('button',{name:'Keyframes',exact:true}).click();
  await expect(page.locator('.key-row')).toHaveCount(1);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('.key-row')).toHaveCount(0);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await expect(page.locator('.key-row')).toHaveCount(1);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await expect(page.getByRole('button',{name:/Offline render/})).toBeEnabled();
  await page.getByRole('button',{name:'Close export',exact:true}).click();
  await page.getByLabel('File actions',{exact:true}).click();
  const download=page.waitForEvent('download');
  await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();
  expect((await download).suggestedFilename()).toMatch(/\.flint$/);
});

test('the existing graph still edits real keyframe values from its contextual entry',async({page})=>{
  await boot(page);await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Add keyframe at playhead',exact:true}).click();
  await page.getByTitle('Next frame',{exact:true}).click();
  await page.getByLabel('X',{exact:true}).fill('1000');
  await page.getByRole('button',{name:'Add keyframe at playhead',exact:true}).click();
  await page.getByRole('button',{name:'Graph editor',exact:true}).click();
  await page.locator('.graph-controls select').first().selectOption('x');
  const point=page.locator('.graph-point').last();await point.scrollIntoViewIfNeeded();
  const before=await page.locator('.key-row').last().innerText(),b=(await point.boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2+12);await page.mouse.up();
  await expect(page.locator('.key-row').last()).not.toHaveText(before);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('.key-row').last()).toHaveText(before);
});

test('keyboard sizing, cancellation, reset and persistence do not enter edit history',async({page})=>{
  await boot(page);
  const sep=page.getByRole('separator',{name:'Resize browser'});
  await sep.focus();await page.keyboard.press('End');const max=Number(await sep.getAttribute('aria-valuemax'));
  await expect(sep).toHaveAttribute('aria-valuenow',String(max));
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await page.reload();await page.getByRole('button',{name:`Open ${scene.name}`,exact:true}).click();
  await expect(sep).toHaveAttribute('aria-valuenow',String(max));
  const box=(await sep.boundingBox())!;
  await page.mouse.move(box.x+4,box.y+20);await page.mouse.down();await page.mouse.move(box.x-80,box.y+20);
  await page.keyboard.press('Escape');await page.mouse.up();
  await expect(sep).toHaveAttribute('aria-valuenow',String(max));
  await page.getByRole('button',{name:'Reset sizes',exact:true}).click();
  await expect(sep).toHaveAttribute('aria-valuenow','264');
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.locator('body').click({position:{x:3,y:3}});
  await page.keyboard.press('Control+Alt+3');await expect(page.getByLabel('Workspace preset')).toHaveValue('Motion');
  await page.keyboard.press('Control+Alt+b');await expect(page.locator('#browser-panel')).toBeVisible();
  await page.keyboard.press('Control+Alt+i');await expect(page.locator('#inspector-panel')).toHaveCount(0);
  await page.getByLabel('Composition name').focus();await page.keyboard.press('Control+Alt+1');
  await expect(page.getByLabel('Workspace preset')).toHaveValue('Motion');
});

test('portrait/landscape and phone transitions retain content and the stored preset',async({page})=>{
  await boot(page);await page.getByLabel('Workspace preset').selectOption('Motion');
  await page.setViewportSize({width:768,height:1024});
  await expect(page.locator('#inspector-panel')).toBeVisible();
  await page.setViewportSize({width:1024,height:768});
  await expect(page.locator('.app')).toHaveAttribute('data-arrangement','tablet');
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('#browser-panel,#inspector-panel')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Play',exact:true})).toHaveCount(1);
  await expect(page.getByLabel('Workspace preset')).toHaveCount(0);
  await page.setViewportSize({width:1280,height:720});
  await expect(page.getByLabel('Workspace preset')).toHaveValue('Motion');
  await expect(page.locator('.clip-block')).toHaveCount(1);
});

test.describe('tablet touch',()=>{
  test.use({hasTouch:true,isMobile:true});
  test('touch divider, timeline pinch and preview gestures are separate from editing',async({page})=>{
    await boot(page,1024,768);
    const cdp=await page.context().newCDPSession(page);
    async function touch(points:{x:number;y:number}[][]){
      const ps=(p:{x:number;y:number}[])=>p.map((p,i)=>({...p,id:i+1}));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:ps(points[0])});
      for(const p of points.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:ps(p)});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    const d=(await page.getByRole('separator',{name:'Resize timeline'}).boundingBox())!;
    const h=(await page.locator('.timeline-panel').boundingBox())!.height;
    await touch([[{x:500,y:d.y+8}],[{x:500,y:d.y-32}]]);
    expect((await page.locator('.timeline-panel').boundingBox())!.height).toBeGreaterThan(h+20);
    const clip=page.locator('.clip-block').first(),width=(await clip.boundingBox())!.width;
    const t=(await page.locator('.timeline-scroll').boundingBox())!,y=t.y+45;
    await touch([[{x:t.x+50,y},{x:t.x+140,y}],[{x:t.x+30,y},{x:t.x+210,y}]]);
    await expect.poll(async()=>(await clip.boundingBox())!.width).toBeGreaterThan(width+100);
    const b=(await page.locator('.preview-board').boundingBox())!,cy=b.y+b.height/2,cx=b.x+b.width/2;
    await touch([[{x:cx-30,y:cy},{x:cx+30,y:cy}],[{x:cx-50,y:cy},{x:cx+50,y:cy}]]);
    await expect(page.getByRole('button',{name:'Fit preview',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Fit preview',exact:true}).tap();
    await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
    await cdp.detach();
  });
});
