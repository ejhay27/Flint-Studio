import {test,expect,type Page} from '@playwright/test';
import {sceneMaskGlow,encodeScene} from './scenes';

test.use({hasTouch:true,isMobile:true});
const scene={...sceneMaskGlow,name:'Phone contract',layers:[{...sceneMaskGlow.layers[0],masks:[],effects:[],duration:90}]};
async function boot(page:Page,width=390){
  await page.setViewportSize({width,height:width===390?844:800});
  await page.goto(`/?project=${encodeScene(scene)}`);
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}
async function save(page:Page){
  await page.getByLabel('File actions',{exact:true}).tap();
  const pending=page.waitForEvent('download');
  await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).tap();
  const stream=await(await pending).createReadStream(),chunks:Buffer[]=[];
  for await(const c of stream)chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString());
}
async function touch(page:Page,points:{x:number;y:number}[][]){
  const cdp=await page.context().newCDPSession(page);
  const withIds=(ps:{x:number;y:number}[])=>ps.map((p,i)=>({...p,id:i+1}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:withIds(points[0])});
  for(const ps of points.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:withIds(ps)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await cdp.detach();
}
for(const width of [390,360])test(`phone ${width}: one transport, reachable tools and full-width focus-contained sheets`,async({page})=>{
  await boot(page,width);
  await expect(page.getByRole('button',{name:'Play',exact:true})).toHaveCount(1);
  for(const name of ['Back to projects','Undo','Redo','Export','Browser','Inspector']){
    const box=await page.getByRole('button',{name,exact:true}).boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x+box!.width).toBeLessThanOrEqual(width);
  }
  const b=await page.locator('.preview-board').boundingBox();expect(b!.width/b!.height).toBeCloseTo(16/9,1);
  const header=await page.locator('.track-sidebar').boundingBox();expect(header!.width).toBe(94);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const time=await page.locator('.time-readout').innerText();
  await page.getByRole('button',{name:'Play',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await expect.poll(()=>page.locator('.time-readout').innerText()).not.toBe(time);
  await page.getByRole('button',{name:'Pause',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Browser',exact:true}).tap();
  const sheet=await page.locator('#browser-panel').boundingBox();
  expect(sheet!.width).toBe(width);expect(sheet!.y).toBeGreaterThan(100);
  for(const name of ['Project','Effects','Fonts','Transitions','Assets','Tools']){
    await page.locator('.tabs').getByRole('button',{name,exact:true}).tap();
    await expect(page.locator('.tabs').getByRole('button',{name,exact:true})).toHaveClass('active');
  }
  await expect(page.getByRole('button',{name:'Snap to clip edges on',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Start',exact:true}).tap();
  await page.getByRole('button',{name:'Close browser',exact:true}).tap();
  await page.locator('.track-name').first().tap();
  await expect(page.getByRole('navigation',{name:'Selected clip tools'})).toBeVisible();
  await page.getByRole('button',{name:'Inspector',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Close inspector',exact:true})).toBeFocused();
  await expect(page.locator('.timeline-panel')).toHaveAttribute('inert','');
  await page.getByRole('button',{name:'Add keyframe at playhead',exact:true}).tap();
  await page.getByLabel('Duration',{exact:true}).fill('80');
  await page.keyboard.press('Escape');
  expect((await save(page)).layers[0]).toMatchObject({duration:80,keys:[{frame:0}]});
});

test('touch tap, move and tail trim each commit once and are undoable',async({page})=>{
  await boot(page);
  const clip=page.locator('.clip-block').first(),box=await clip.boundingBox();
  await clip.tap({position:{x:40,y:20}});
  await touch(page,[[{x:box!.x+40,y:box!.y+20}],[{x:box!.x+80,y:box!.y+20}],[{x:box!.x+120,y:box!.y+20}]]);
  expect((await save(page)).layers[0].start).toBe(20);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  expect((await save(page)).layers[0].start).toBe(0);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  // Right edge must be on-screen. Numeric trim keeps this a real existing trim contract.
  await page.getByRole('button',{name:'Inspector',exact:true}).tap();
  await page.getByLabel('Duration',{exact:true}).fill('40');
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  const handle=await clip.locator('.clip-handle').boundingBox();
  await touch(page,[[{x:handle!.x+10,y:handle!.y+20}],[{x:handle!.x+50,y:handle!.y+20}]]);
  expect((await save(page)).layers[0].duration).toBe(50);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  expect((await save(page)).layers[0].duration).toBe(40);
});

test('two-finger timeline zoom cancels pending clip edits; background drags scroll without seeking',async({page})=>{
  await boot(page);
  await page.locator('.track-name').first().tap();
  const t=await page.locator('.timeline-scroll').boundingBox(),y=t!.y+48,x=t!.x;
  await touch(page,[[{x:x+50,y},{x:x+140,y}],[{x:x+30,y},{x:x+210,y}]]);
  await expect(page.getByTitle('Zoom in',{exact:true})).toBeVisible();
  await expect.poll(()=>page.locator('.clip-block').first().evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThan(500);
  expect((await save(page)).layers[0]).toMatchObject({start:0,duration:90});
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  const before=await page.locator('.time-readout').innerText();
  // Below the clip: pan is not seek.
  const py=t!.y+t!.height-15;
  await touch(page,[[{x:x+200,y:py}],[{x:x+40,y:py}]]);
  expect(await page.locator('.timeline-scroll').evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect(page.locator('.time-readout')).toHaveText(before);
});

test('preview pinch and pan are view-only; Fit restores the composition',async({page})=>{
  await boot(page);
  const p=await page.locator('.preview-board').boundingBox(),x=p!.x,y=p!.y+p!.height/2;
  await touch(page,[[{x:x+100,y},{x:x+200,y}],[{x:x+60,y},{x:x+260,y}]]);
  await expect(page.locator('.phone-preview-status')).toHaveText(/^200%\s*·\s*(Full|Half|Draft)$/);
  const before=await page.locator('.preview-board').getAttribute('style');
  await touch(page,[[{x:x+180,y}],[{x:x+220,y:y+15}]]);
  expect(await page.locator('.preview-board').getAttribute('style')).not.toBe(before);
  await page.getByRole('button',{name:'Fit preview',exact:true}).tap();
  await expect(page.locator('.phone-preview-status')).toHaveText(/^100%\s*·\s*(Full|Half|Draft)$/);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Preview controls',exact:true}).tap();
  await page.getByTitle('Preview quality',{exact:true}).selectOption('Half');
  await page.getByRole('button',{name:'Preview controls',exact:true}).tap();
  const data=await save(page);expect(data.width).toBe(scene.width);expect(data.height).toBe(scene.height);
});

test('long press opens clip properties and cancelling a gesture never edits',async({page})=>{
  await boot(page);
  const clip=page.locator('.clip-block').first(),b=await clip.boundingBox();
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b!.x+40,y:b!.y+20}]});
  await expect(page.getByRole('dialog',{name:'Inspector',exact:true})).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b!.x+40,y:b!.y+20}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b!.x+90,y:b!.y+20}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await cdp.detach();
  expect((await save(page)).layers[0]).toMatchObject({start:0,duration:90});
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});

test('expanded properties, touch multiselection, grouping and layer reorder remain real edits',async({page})=>{
  const second={...scene.layers[0],id:'second',name:'Second shape',start:30};
  await page.setViewportSize({width:390,height:844});
  await page.goto(`/?project=${encodeScene({...scene,layers:[scene.layers[0],second]})}`);
  await page.locator('.track-name').first().tap();
  await page.getByRole('button',{name:'Inspector',exact:true}).tap();
  const before=(await page.locator('#inspector-panel').boundingBox())!.height;
  await page.getByRole('button',{name:'Expand inspector',exact:true}).tap();
  expect((await page.locator('#inspector-panel').boundingBox())!.height).toBeGreaterThan(before);
  await page.getByRole('button',{name:'Layer down',exact:true}).tap();
  await page.getByRole('button',{name:'Multi-select off',exact:true}).tap();
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  expect((await save(page)).layers.map((l:any)=>l.id)).toEqual(['second',scene.layers[0].id]);
  await page.locator('.track-name').first().tap();
  await page.getByLabel('File actions',{exact:true}).tap();
  await page.getByRole('button',{name:'Timeline tools',exact:true}).tap();
  await page.getByRole('button',{name:'Group selected layers',exact:true}).tap();
  await page.getByRole('button',{name:'Close browser',exact:true}).tap();
  const data=await save(page);
  expect(data.layers).toHaveLength(3);expect(data.layers[0].kind).toBe('group');
  expect(data.layers.slice(1).every((l:any)=>l.parentId===data.layers[0].id)).toBe(true);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  expect((await save(page)).layers).toHaveLength(2);
});

test('touch transition badge opens its existing inspector, and resize remains undoable',async({page})=>{
  const second={...scene.layers[0],id:'incoming',start:20,duration:60};
  await page.setViewportSize({width:390,height:844});
  await page.goto(`/?project=${encodeScene({...scene,layers:[scene.layers[0],second],transitions:[{uid:'boundary',type:'crossfade',from:scene.layers[0].id,to:'incoming',start:20,duration:10,intensity:1,direction:1,enabled:true,keys:[]}]})}`);
  await page.locator('.transition-indicator').tap();
  await expect(page.locator('.transition-inspector')).toBeVisible();
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  const b=(await page.locator('.transition-indicator').boundingBox())!;
  await touch(page,[[{x:b.x+8,y:b.y+8}],[{x:b.x+28,y:b.y+8}]]);
  expect((await save(page)).transitions[0].duration).toBe(15);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  expect((await save(page)).transitions[0].duration).toBe(10);
});

test('clip-edge snapping, frame stepping and fullscreen have working phone paths',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto(`/?project=${encodeScene({...scene,layers:[scene.layers[0],{...scene.layers[0],id:'edge',start:30}]})}`);
  await page.locator('.track-name').first().tap();
  const b=(await page.locator('.clip-block').first().boundingBox())!;
  await touch(page,[[{x:b.x+40,y:b.y+20}],[{x:b.x+156,y:b.y+20}]]);
  expect((await save(page)).layers[0].start).toBe(30);
  await page.getByTitle('Next frame',{exact:true}).tap();
  await expect(page.locator('.time-readout')).toContainText('00:00:01');
  await page.getByRole('button',{name:'Fullscreen preview',exact:true}).tap();
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.className)).toBe('preview-wrap');
  await page.getByRole('button',{name:'Fullscreen preview',exact:true}).tap();
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false);
});

test('phone Text and Duplicate activate once per touch and retain contextual fields',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await page.getByRole('button',{name:'New project',exact:true}).tap();
  await page.getByRole('button',{name:'Create project',exact:true}).tap();
  await expect(page.getByRole('navigation',{name:'Project tools'})).toBeVisible();
  await page.locator('.phone-context').getByRole('button',{name:'Text',exact:true}).tap();
  await expect(page.locator('.clip-block')).toHaveCount(1);
  await page.locator('.right-panel textarea').fill('OPENING / 01');
  await expect(page.locator('.right-panel')).toContainText('TYPOGRAPHY');
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  await page.getByRole('button',{name:'Duplicate clip',exact:true}).tap();
  await expect(page.locator('.clip-block')).toHaveCount(2);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  await expect(page.locator('.clip-block')).toHaveCount(1);
  expect((await save(page)).layers[0].text).toBe('OPENING / 01');
});

test('phone track and tail-trim targets also work with an external keyboard',async({page})=>{
  await boot(page);
  await page.locator('.track-name').first().focus();await page.keyboard.press('Enter');
  await expect(page.locator('.track-name').first()).toHaveAttribute('aria-pressed','true');
  await page.getByRole('slider',{name:'Trim end of plate',exact:true}).focus();
  await page.keyboard.press('ArrowLeft');
  expect((await save(page)).layers[0].duration).toBe(89);
  await page.getByRole('button',{name:'Undo',exact:true}).tap();
  expect((await save(page)).layers[0].duration).toBe(90);
});

test('audio context opens real volume/fade controls instead of advertising unsupported effects',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto(`/?project=${encodeScene({...scene,layers:[{...scene.layers[0],kind:'audio',name:'Sound bed',fadeIn:0,fadeOut:0,pan:0}]})}`);
  await page.locator('.track-name').first().tap();
  await expect(page.locator('.phone-context').getByRole('button',{name:'Effects',exact:true})).toHaveCount(0);
  await page.locator('.phone-context').getByRole('button',{name:'Audio',exact:true}).tap();
  const volume=page.getByLabel('Volume',{exact:true});
  await volume.scrollIntoViewIfNeeded();
  await expect(volume).toBeInViewport();
  await volume.focus();await page.keyboard.press('ArrowLeft');
  await page.getByLabel('Fade in',{exact:true}).fill('5');
  await page.getByRole('button',{name:'Mute',exact:true}).tap();
  await page.getByRole('button',{name:'Close inspector',exact:true}).tap();
  expect((await save(page)).layers[0]).toMatchObject({volume:.99,fadeIn:5,muted:true});
});

test('rotation keeps project state and accessible transport across phone and tablet sizes',async({page})=>{
 await boot(page,390);
 const original=(await save(page)).layers[0];
 for(const [width,height,layout] of [[844,390,'tablet'],[800,1100,'tablet'],[1100,800,'tablet'],[390,844,'phone']] as const){
  await page.setViewportSize({width,height});
  await expect(page.locator('.app')).toHaveAttribute('data-layout',layout);
  await expect(page.getByRole('button',{name:'Play',exact:true})).toBeVisible();
  await expect(page.locator('.timeline-scroll')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 expect((await save(page)).layers[0]).toMatchObject({id:original.id,start:original.start,duration:original.duration});
 await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('lost touch capture restores clip position without committing history',async({page})=>{
 await boot(page);const clip=page.locator('.clip-block').first();
 await clip.tap({position:{x:40,y:20}});
 const b=(await clip.boundingBox())!,cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+40,y:b.y+20,id:1}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+100,y:b.y+20,id:1}]});
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
 expect((await save(page)).layers[0]).toMatchObject({start:0,duration:90});
 await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});

test('valid image import and corrupt image rejection keep the mobile editor alive',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'New project',exact:true}).tap();
 await page.getByRole('button',{name:'Create project',exact:true}).tap();
 await expect(page.locator('.timeline-scroll')).toBeVisible();
 const file=page.locator('input[type=file][multiple]').first();
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;const ctx=c.getContext('2d')!;ctx.fillStyle='#da4827';ctx.fillRect(0,0,64,64);return c.toDataURL('image/png').split(',')[1]});
 await file.setInputFiles({name:'phone.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(page.locator('.clip-block')).toHaveCount(1);
 await file.setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid image')});
 await expect(page.getByText('Could not import broken.png',{exact:false})).toBeVisible();
 await expect(page.locator('.clip-block')).toHaveCount(1);
 await expect(page.locator('.timeline-scroll')).toBeVisible();
});

test('phone composition presets and grouped export remain functional',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'New project',exact:true}).tap();
 await page.getByRole('button',{name:'Portrait',exact:true}).tap();
 await expect(page.getByLabel('Width',{exact:true})).toHaveValue('1080');
 await expect(page.getByLabel('Height',{exact:true})).toHaveValue('1920');
 await page.getByRole('button',{name:'Create project',exact:true}).tap();
 await expect(page.locator('.timeline-scroll')).toBeVisible();
 await page.getByRole('button',{name:'Export',exact:true}).tap();
 const panel=page.getByRole('dialog',{name:'Export project'});
 await expect(panel.getByRole('heading',{name:'Video',exact:true})).toBeVisible();
 await expect(panel.getByRole('button',{name:'MP4 (H.264 / AAC)',exact:true})).toBeVisible();
 await expect(panel.getByRole('heading',{name:'Project files',exact:true})).toBeAttached();
 await panel.getByRole('button',{name:'Close export',exact:true}).tap();
 await expect(panel).toHaveCount(0);
});

test('selected layer exposes keyframe navigation and true curve mode',async({page})=>{
 await boot(page);
 await page.locator('.clip-block').first().tap({position:{x:40,y:20}});
 await page.getByRole('button',{name:'Keyframes',exact:true}).tap();
 await expect(page.getByRole('button',{name:'Add transform keyframe',exact:true})).toBeVisible();
 await expect(page.getByRole('img',{name:'Transform value graph'})).toBeAttached();
 await page.getByLabel('Transform graph mode').selectOption('speed');
 await expect(page.getByRole('img',{name:'Transform speed graph'})).toBeAttached();
 await expect(page.getByText('Speed (units per second) · read only',{exact:true})).toBeAttached();
});

test('effect search, favorites, application and inspector section jumps work on phone',async({page})=>{
 await boot(page);
 await page.locator('.clip-block').first().tap({position:{x:40,y:20}});
 await page.locator('.phone-context').getByRole('button',{name:'Effects',exact:true}).tap();
 const browser=page.locator('#browser-panel');
 await browser.getByRole('textbox',{name:'Search effects'}).fill('bright region bloom');
 await expect(browser.getByRole('button',{name:'Apply Glow',exact:true})).toBeVisible();
 await browser.getByRole('button',{name:'Favorite Glow',exact:true}).tap();
 await browser.getByRole('button',{name:'Favorites',exact:true}).tap();
 await expect(browser.getByRole('button',{name:'Apply Glow',exact:true})).toBeVisible();
 await browser.getByRole('button',{name:'Apply Glow',exact:true}).tap();
 await browser.getByRole('button',{name:'View stack',exact:true}).tap();
 const inspector=page.locator('#inspector-panel');
 await expect(inspector.locator('.effect-card').filter({hasText:'Glow'})).toBeVisible();
 await inspector.getByRole('button',{name:'Collapse all inspector sections'}).tap();
 const masks=inspector.getByRole('button',{name:'MASKS',exact:true});
 await expect(masks).toHaveAttribute('aria-expanded','false');
 await inspector.getByLabel('Jump to inspector section').selectOption('MASKS');
 await expect(masks).toHaveAttribute('aria-expanded','true');
 await expect(inspector.locator('.mask-add')).toBeVisible();
});

test('project browser can find, rename and lock a composition layer',async({page})=>{
 await boot(page);
 await page.getByRole('button',{name:'Browser',exact:true}).tap();
 const browser=page.locator('#browser-panel');
 await browser.getByRole('button',{name:'All layers',exact:true}).tap();
 const row=browser.locator('.media-layer-row').first();
 const oldName=await row.locator('strong').innerText();
 await browser.getByRole('textbox',{name:'Search project layers'}).fill(oldName);
 await expect(row).toBeVisible();
 await row.getByRole('button',{name:'Rename '+oldName,exact:true}).tap();
 await row.getByRole('textbox',{name:'Layer name'}).fill('Renamed layer');
 await row.getByRole('button',{name:'Save',exact:true}).tap();
 await browser.getByRole('button',{name:'Clear layer search'}).tap();
 await browser.getByRole('button',{name:'Lock project layer Renamed layer',exact:true}).tap();
 await expect(browser.getByRole('button',{name:'Rename Renamed layer',exact:true})).toBeDisabled();
 await browser.getByRole('button',{name:'Close browser',exact:true}).tap();
 const data=await save(page);expect(data.layers[0].name).toBe('Renamed layer');expect(data.layers[0].locked).toBe(true);
});
test('transition discovery filters by name and requires two visual layers',async({page})=>{
 await boot(page);
 await page.getByRole('button',{name:'Browser',exact:true}).tap();
 const browser=page.locator('#browser-panel');
 await browser.locator('.tabs').getByRole('button',{name:'Transitions',exact:true}).tap();
 await browser.getByRole('textbox',{name:'Search transitions'}).fill('Crossfade');
 await expect(browser.getByRole('button',{name:'Configure Crossfade',exact:true})).toBeDisabled();
 await expect(browser.getByText('Add two visual layers to create a transition.',{exact:true})).toBeVisible();
});

test('phone mask editing opens canvas and returns to selected mask properties',async({page})=>{
 await boot(page);
 await page.locator('.clip-block').first().tap({position:{x:40,y:20}});
 await page.getByRole('button',{name:'Inspector',exact:true}).tap();
 const inspector=page.locator('#inspector-panel');
 await inspector.getByLabel('Jump to inspector section').selectOption('MASKS');
 await inspector.getByLabel('Add mask shape').selectOption('rectangle');
 await inspector.getByRole('button',{name:'Edit points on canvas',exact:true}).tap();
 await expect(page.locator('.canvas-edit-bar')).toBeVisible();
 await expect(inspector).toHaveCount(0);
 await page.locator('.canvas-edit-bar').getByRole('button',{name:'Done',exact:true}).tap();
 await expect(inspector.getByRole('button',{name:'MASKS',exact:true})).toHaveAttribute('aria-expanded','true');
 await expect(inspector.getByRole('button',{name:'Edit points on canvas',exact:true})).toBeVisible();
});
