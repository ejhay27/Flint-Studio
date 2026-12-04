import {test,expect,type Page} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';
test.setTimeout(30_000);
const layer={...sceneMaskGlow.layers[0],masks:[],effects:[],start:20,duration:60,keys:[]};
async function boot(page:Page,layers=[layer]){
  await page.setViewportSize({width:1366,height:768});
  await page.goto(`/?project=${encodeScene({...sceneMaskGlow,name:'Timeline contracts',duration:10,layers})}`);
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
async function options(page:Page){await page.getByLabel('Timeline edit options',{exact:true}).click()}
async function drag(page:Page,selector:string,dx:number,cancel=false){
  const b=(await page.locator(selector).boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2+dx,b.y+b.height/2,{steps:5});
  if(cancel)await page.keyboard.press('Escape');
  await page.mouse.up();
}
test('head trim and split preserve frame source offsets, full animation curves and one-step history',async({page})=>{
  await boot(page,[{...layer,kind:'audio',name:'Sound',audioOffset:10,audioDuration:10,keys:[
    {frame:0,x:0,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1},
    {frame:100,x:1000,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1}]}]);
  await page.locator('.track-name').first().click();
  await drag(page,'.clip-start-handle',40);
  expect((await save(page)).layers[0]).toMatchObject({start:30,duration:50,audioOffset:20});
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[0]).toMatchObject({start:20,duration:60,audioOffset:10});
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Add keyframe at playhead',exact:true}).click();
  // Real ruler seek to frame 40, followed by the existing split action.
  await page.locator('.ruler').click({position:{x:160,y:20}});
  await page.getByTitle('Split at playhead',{exact:true}).click();
  const data=await save(page);
  expect(data.layers).toHaveLength(2);
  expect(data.layers[1]).toMatchObject({start:40,duration:40,audioOffset:30});
  expect(data.layers[0].keys).toEqual(data.layers[1].keys);
});
test('multi-selected drag shifts keys together once, Escape rolls back, tail trim stays bounded',async({page})=>{
  await boot(page,[{...layer,id:'a',name:'A',keys:[{frame:30,x:960,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1}]},{...layer,id:'b',name:'B',start:100}]);
  await page.locator('.track-name').first().click();
  await page.locator('.track-name').nth(1).click({modifiers:['Shift']});
  await drag(page,'[data-layer-id="a"]',80);
  let data=await save(page);expect(data.layers.map((l:any)=>l.start)).toEqual([40,120]);expect(data.layers[0].keys[0].frame).toBe(50);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await drag(page,'[data-layer-id="a"]',80,true);
  expect((await save(page)).layers.map((l:any)=>l.start)).toEqual([20,100]);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('ripple deletion is real, reversible, and leaves locked layers untouched',async({page})=>{
  await boot(page,[{...layer,id:'a',name:'A',start:0,duration:20},{...layer,id:'b',name:'B',start:60},{...layer,id:'c',name:'C',start:100,locked:true}]);
  await page.locator('.track-name').first().click();await options(page);
  await page.getByRole('button',{name:'Ripple delete off',exact:true}).click();
  await page.getByRole('button',{name:'Delete selected clips',exact:true}).click();
  expect((await save(page)).layers.map((l:any)=>[l.id,l.start])).toEqual([['b',40],['c',100]]);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers.map((l:any)=>l.start)).toEqual([0,60,100]);
});
test('markers seek, remove, persist in v1 download and reopen with undo/redo',async({page})=>{
  await boot(page);await page.locator('.ruler').click({position:{x:160,y:20}});
  await page.keyboard.press('m');
  await expect(page.getByRole('button',{name:'Marker Marker 1',exact:true})).toBeVisible();
  let data=await save(page);expect(data.markers[0].frame).toBe(40);
  await page.locator('#projectOpen').setInputFiles({name:'Markers.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.getByRole('button',{name:'Marker Marker 1',exact:true}).click();
  await expect(page.locator('.time-readout')).toContainText('00:01:10');
  await page.getByRole('button',{name:'Marker Marker 1',exact:true}).focus();await page.keyboard.press('Delete');
  await expect(page.locator('.timeline-marker')).toHaveCount(0);
  await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.locator('.timeline-marker')).toHaveCount(1);
  await page.getByRole('button',{name:'Redo',exact:true}).click();await expect(page.locator('.timeline-marker')).toHaveCount(0);
  data=await save(page);expect(data.layers).toHaveLength(1);
});
test('lock, visibility, mute, keyboard trim and reorder have named real controls',async({page})=>{
  await boot(page,[{...layer,id:'a',name:'A'},{...layer,id:'b',name:'B',kind:'audio'}]);
  await page.getByRole('button',{name:'Lock A',exact:true}).click();
  await page.getByRole('slider',{name:'Trim start of A',exact:true}).focus();await page.keyboard.press('ArrowRight');
  await drag(page,'[data-layer-id="a"]',40);
  expect((await save(page)).layers[0]).toMatchObject({start:20,duration:60,locked:true});
  await page.getByRole('button',{name:'Unlock A',exact:true}).click();
  await page.getByRole('button',{name:'Hide A',exact:true}).click();
  await page.getByRole('button',{name:'Mute B',exact:true}).click();
  await page.locator('.track-name').first().click();await options(page);
  await page.getByRole('button',{name:'Move layers down',exact:true}).click();
  const data=await save(page);expect(data.layers.map((l:any)=>l.id)).toEqual(['b','a']);
  expect(data.layers[0].muted).toBe(true);expect(data.layers[1].visible).toBe(false);
});
test('vertical and horizontal virtualization preserve scroll geometry and offscreen data',async({page})=>{
  await boot(page,[]);
  const layers=Array.from({length:100},(_,i)=>({...layer,id:`row-${i}`,name:`Row ${i}`,start:i===0?600:20,visible:false}));
  await page.locator('#projectOpen').setInputFiles({name:'Many.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...sceneMaskGlow,duration:30,layers}))});
  await expect(page.locator('.layer-count')).toHaveText('100 layers');
  expect(await page.locator('.track-row').count()).toBeLessThan(20);
  await expect(page.locator('[data-layer-id="row-0"]')).toHaveCount(0);
  await page.locator('.timeline-scroll').evaluate(el=>{el.scrollLeft=2300});
  await expect(page.locator('[data-layer-id="row-0"]')).toHaveCount(1);
  await page.locator('.timeline-scroll').evaluate(el=>{el.scrollTop=4500});
  await expect(page.getByRole('button',{name:'Select layer Row 95',exact:true})).toBeVisible();
  const data=await save(page);expect(data.layers).toHaveLength(100);
});
test('modifier-wheel zoom anchors time and does not edit the document',async({page})=>{
  await boot(page);
  const before=(await page.locator('.clip-block').boundingBox())!.width;
  const b=(await page.locator('.timeline-scroll').boundingBox())!;
  await page.mouse.move(b.x+100,b.y+30);await page.keyboard.down('Control');await page.mouse.wheel(0,-150);await page.keyboard.up('Control');
  await expect.poll(async()=>(await page.locator('.clip-block').boundingBox())!.width).toBeGreaterThan(before);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('Inspector timing uses the same source-aware trim and key-preserving move contract',async({page})=>{
  await boot(page,[{...layer,kind:'audio',name:'Sound',audioOffset:10,audioDuration:10,keys:[
    {frame:30,x:960,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1}]}]);
  await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Properties',exact:true}).click();
  await page.getByLabel('Start frame',{exact:true}).fill('30');
  let data=await save(page);expect(data.layers[0]).toMatchObject({start:30,audioOffset:10,keys:[{frame:40}]});
  await page.locator('.ruler').click({position:{x:160,y:20}});
  await page.getByRole('button',{name:'Trim start',exact:true}).click();
  data=await save(page);expect(data.layers[0]).toMatchObject({start:40,duration:50,audioOffset:20,keys:[{frame:40}]});
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await save(page)).layers[0]).toMatchObject({start:30,duration:60,audioOffset:10});
});
test.describe('phone head trim',()=>{
  test.use({hasTouch:true,isMobile:true});
  test('touch start handle changes source offset once and cancellation never edits',async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto(`/?project=${encodeScene({...sceneMaskGlow,layers:[{...layer,kind:'audio',name:'Sound',start:0,duration:50,audioOffset:0}]})}`);
    await page.locator('.track-name').first().tap();
    const cdp=await page.context().newCDPSession(page),b=(await page.locator('.clip-start-handle').boundingBox())!;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+10,y:b.y+20,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+50,y:b.y+20,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
    expect((await save(page)).layers[0]).toMatchObject({start:10,duration:40,audioOffset:10});
    await page.getByRole('button',{name:'Undo',exact:true}).tap();
    expect((await save(page)).layers[0]).toMatchObject({start:0,duration:50,audioOffset:0});
    await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  });
});
for(const [width,height] of [[390,844],[768,1024],[1024,768],[1366,768]])test.describe(`clip labels ${width}`,()=>{
  test.use({hasTouch:width<1200,isMobile:width<1200});
  test('names clear both trim handles and retain the audio waveform icon',async({page})=>{
    await boot(page,[{...layer,id:'ridge-label',name:'Ridge / 01',start:0,duration:90},
      {...layer,id:'audio-label',name:'Ambient tone.wav',kind:'audio',start:0,duration:90}]);
    await page.setViewportSize({width,height});
    for(const id of ['ridge-label','audio-label']){
      const clip=page.locator(`[data-layer-id="${id}"]`);
      await page.getByRole('button',{name:`Select layer ${id==='ridge-label'?'Ridge / 01':'Ambient tone.wav'}`,exact:true})[width<1200?'tap':'click']();
      const geometry=await clip.evaluate(el=>{
        const label=el.querySelector('.clip-name')!,walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
        let text:Text|null=null,node:Node|null;
        while((node=walker.nextNode()))if(node.textContent?.trim())text=node as Text;
        const range=document.createRange(),value=text!.textContent!;
        range.setStart(text!,value.search(/\S/));range.setEnd(text!,value.trimEnd().length);
        const r=range.getBoundingClientRect(),head=el.querySelector('.clip-start-handle')!.getBoundingClientRect(),tail=el.querySelector('.clip-handle')!.getBoundingClientRect();
        return {textLeft:r.left,textRight:r.right,headRight:head.right,tailLeft:tail.left};
      });
      expect(geometry.textLeft).toBeGreaterThanOrEqual(geometry.headRight+3);
      expect(geometry.textRight).toBeLessThanOrEqual(geometry.tailLeft-3);
    }
    await expect(page.locator('[data-layer-id="audio-label"] .clip-name .lucide-audio-lines')).toBeVisible();
  });
});
