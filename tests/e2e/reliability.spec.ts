import {test,expect,type Page} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';
const key=(frame:number,x:number)=>({frame,x,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1});
const clip={...sceneMaskGlow.layers[0],id:'a',name:'A',start:0,duration:90,masks:[],effects:[],keys:[key(0,900),key(60,1000)]};
async function boot(page:Page,layers:any[]=[clip]){
  await page.setViewportSize({width:1366,height:768});
  await page.goto(`/?project=${encodeScene({...sceneMaskGlow,name:'Reliable edits',duration:8,layers})}`);
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}
async function save(page:Page){
  await page.getByLabel('File actions',{exact:true}).click();
  const pending=page.waitForEvent('download');
  await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();
  const stream=await(await pending).createReadStream(),chunks:Buffer[]=[];
  for await(const c of stream)chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString());
}
async function graph(page:Page){
  await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Graph editor',exact:true}).click();
  await page.locator('.graph-controls select').first().selectOption('x');
}
async function dragPoint(page:Page,cancel=false){
  const point=page.locator('.graph-point').last();await point.scrollIntoViewIfNeeded();
  const b=(await point.boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2-15,b.y+b.height/2+12,{steps:6});
  if(cancel)await page.keyboard.press('Escape');
  await page.mouse.up();
}
test('a no-op at the first row preserves redo and does not create phantom undo',async({page})=>{
  await boot(page);await page.getByRole('button',{name:'Lock A',exact:true}).click();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.locator('.track-name').first().click();
  await page.getByLabel('Timeline edit options',{exact:true}).click();
  await page.getByRole('button',{name:'Move layers up',exact:true}).click();
  await expect(page.getByRole('button',{name:'Redo',exact:true})).toBeEnabled();
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  expect((await save(page)).layers[0].locked).toBe(true);
});
test('locked graph keys cannot be changed by direct point dragging',async({page})=>{
  await boot(page,[{...clip,locked:true}]);await graph(page);await dragPoint(page);
  expect((await save(page)).layers[0].keys).toEqual(clip.keys);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('one graph gesture is one undo step; Escape preserves the redo branch',async({page})=>{
  await boot(page);await graph(page);await dragPoint(page);
  expect((await save(page)).layers[0].keys).not.toEqual(clip.keys);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[0].keys).toEqual(clip.keys);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await dragPoint(page,true);
  expect((await save(page)).layers[0].keys).toEqual(clip.keys);
  await expect(page.getByRole('button',{name:'Redo',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  expect((await save(page)).layers[0].keys).not.toEqual(clip.keys);
});
test('group and pre-comp commands reject mixed locked selections atomically',async({page})=>{
  await boot(page,[{...clip,locked:true},{...clip,id:'b',name:'B',keys:[]}]);
  await page.locator('.track-name').first().click();
  await page.locator('.track-name').nth(1).click({modifiers:['Shift']});
  await page.getByTitle('Group selected layers',{exact:true}).click();
  expect((await save(page)).layers.map((l:any)=>[l.id,l.parentId])).toEqual([['a',undefined],['b',undefined]]);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Make pre-comp',exact:true}).click();
  expect((await save(page)).layers.map((l:any)=>l.id)).toEqual(['a','b']);
});
test('nested composition history stays in its scope and parent undo reverses the child session once',async({page})=>{
  await boot(page,[{...clip,id:'comp',name:'Nested',kind:'comp',keys:[],compLayers:[{...clip,id:'child',name:'Child'}]}]);
  await page.locator('.track-name').first().click();await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByLabel('Start frame',{exact:true}).fill('10');
  await page.getByRole('button',{name:'Edit contents',exact:true}).click();
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.locator('.track-name').first().click();await page.getByLabel('Start frame',{exact:true}).fill('5');
  expect((await save(page)).layers[0]).toMatchObject({id:'comp',start:10,compLayers:[{id:'child',start:5}]});
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:'Select layer Child',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await page.getByRole('button',{name:/Parent comp/}).click();
  let data=await save(page);expect(data.layers[0]).toMatchObject({id:'comp',start:10,compLayers:[{id:'child',start:5}]});
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  data=await save(page);expect(data.layers[0]).toMatchObject({start:10,compLayers:[{start:0}]});
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[0].start).toBe(0);
});
test('document undo shortcuts work outside fields and leave native field editing alone',async({page})=>{
  await boot(page);await page.getByRole('button',{name:'Lock A',exact:true}).click();
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button',{name:'Lock A',exact:true})).toBeVisible();
  await page.keyboard.press('Control+Shift+z');
  await expect(page.getByRole('button',{name:'Unlock A',exact:true})).toBeVisible();
  await page.getByLabel('Composition name').focus();await page.keyboard.press('Control+z');
  expect((await save(page)).layers[0].locked).toBe(true);
});
test('entering a locked composition is blocked and no-edit navigation preserves parent redo',async({page})=>{
  await boot(page,[{...clip,id:'comp',name:'Nested',kind:'comp',keys:[],compLayers:[{...clip,id:'child',name:'Child'}]}]);
  await page.getByRole('button',{name:'Lock Nested',exact:true}).click();
  await page.locator('.track-name').first().click();await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Edit contents',exact:true}).click();
  await expect(page.getByRole('button',{name:'Select layer Nested',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.getByRole('button',{name:'Edit contents',exact:true}).click();
  await page.getByRole('button',{name:/Parent comp/}).click();
  await expect(page.getByRole('button',{name:'Redo',exact:true})).toBeEnabled();
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('mask point gestures commit once, cancel safely, and respect locked layers',async({page})=>{
  const masked={...clip,keys:[],masks:sceneMaskGlow.layers[0].masks};
  await boot(page,[masked]);await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.locator('.mask-name').first().click();
  await page.getByRole('button',{name:'Edit points on canvas',exact:true}).click();
  const canvas=page.locator('.chrome-overlay');
  async function maskDrag(cancel=false){
    const b=(await canvas.boundingBox())!,x=b.x+700/1920*b.width,y=b.y+380/1080*b.height;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y+12,{steps:5});
    if(cancel)await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await maskDrag();expect((await save(page)).layers[0].masks[0].points).not.toEqual(masked.masks[0].points);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[0].masks[0].points).toEqual(masked.masks[0].points);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await maskDrag(true);expect((await save(page)).layers[0].masks[0].points).toEqual(masked.masks[0].points);
  await expect(page.getByRole('button',{name:'Redo',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Lock A',exact:true}).click();
  await maskDrag();expect((await save(page)).layers[0].masks[0].points).toEqual(masked.masks[0].points);
});
test('camera guide drag is one cancellable transaction and locked camera position is preserved',async({page})=>{
  const camera={...clip,id:'camera',name:'Camera',kind:'camera',keys:[]};
  await boot(page,[clip,camera]);
  const overlay=page.locator('.camera-guide-overlay');
  async function cameraDrag(cancel=false){
    const b=(await overlay.boundingBox())!,x=b.x+b.width*.4,y=b.y+b.height*.5;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+25,y+15,{steps:5});
    if(cancel)await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await cameraDrag();expect((await save(page)).layers[1].x).not.toBe(camera.x);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[1].x).toBe(camera.x);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await cameraDrag(true);await expect(page.getByRole('button',{name:'Redo',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Lock Camera',exact:true}).click();await cameraDrag();
  expect((await save(page)).layers[1].x).toBe(camera.x);
});
test('camera guide click-to-position remains functional and undoable',async({page})=>{
  await boot(page,[clip,{...clip,id:'camera',name:'Camera',kind:'camera',keys:[]}]);
  const overlay=page.locator('.camera-guide-overlay'),b=(await overlay.boundingBox())!;
  await overlay.click({position:{x:b.width*.3,y:b.height*.4}});
  expect((await save(page)).layers[1].x).toBeCloseTo(1920*.3,0);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[1].x).toBe(clip.x);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
for(const reason of ['pointercancel','lostpointercapture'])test(`graph ${reason} discards the draft without a history entry`,async({page})=>{
  await boot(page);await graph(page);
  const point=page.locator('.graph-point').last();await point.scrollIntoViewIfNeeded();
  const b=(await point.boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2-10,b.y+b.height/2+12,{steps:4});
  await point.evaluate((el,reason)=>{
    if(reason==='lostpointercapture')el.releasePointerCapture(1);
    else window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1}));
  },reason);
  await page.mouse.up();
  expect((await save(page)).layers[0].keys).toEqual(clip.keys);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
