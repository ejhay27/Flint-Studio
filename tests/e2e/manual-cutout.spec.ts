import {test,expect,type Page} from '@playwright/test';
import {portraitScene} from './cutout-fixture';
test.use({actionTimeout:20_000});
async function importScene(page:Page,scene:unknown,home=false){
 if(home)await page.goto('/');
 else await page.getByLabel('File actions',{exact:true}).click();
 const chooser=page.waitForEvent('filechooser');
 await (home?page.getByRole('button',{name:'Open / import',exact:true}):page.locator('.file-menu-items').getByRole('button',{name:'Open',exact:true})).click();
 await(await chooser).setFiles({name:'portrait.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(scene))});
 await expect(page.locator('canvas.spatial-live')).toBeVisible();
 await expect.poll(async()=>(await sample(page,230,120))[0]).toBeGreaterThan(140);
}
async function range(page:Page,label:string,value:number){
 const input=page.getByLabel(label,{exact:true});
 // Use the range control's real keyboard interaction, not document injection.
 const min=Number(await input.getAttribute('min')||0),step=Number(await input.getAttribute('step')||1);
 await input.press('Home');for(let i=0;i<Math.round((value-min)/step);i++)await input.press('ArrowRight');
}
async function open(page:Page,width:number,scene=portraitScene()){
 await page.setViewportSize({width,height:width===390?844:width===768?1024:768});
 await importScene(page,scene,true);
 await page.getByRole('button',{name:'Select layer Eileen Collins',exact:true}).click();
 await page.getByRole('button',{name:width<700?'Inspector':'Properties',exact:true}).click();
 await page.getByRole('button',{name:'Manual cutout',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Manual cutout',exact:true})).toBeVisible();
 // Measure a truly empty matte through the same multipass renderer, not an
 // assumed hex color (the unmasked fast path uses different clear precision).
 await page.getByRole('button',{name:'Hide all',exact:true}).click();
 await expect.poll(async()=>(await sample(page,230,120))[0]).toBeLessThan(30);
 const background=await sample(page,425,80);
 await page.getByRole('button',{name:'Undo cutout edit',exact:true}).click();
 await expect.poll(async()=>(await sample(page,230,120))[0]).toBeGreaterThan(140);
 return background;
}
async function sample(page:Page,x:number,y:number){
 return page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement,{x,y})=>{const t=document.createElement('canvas');t.width=t.height=512;const g=t.getContext('2d')!;g.drawImage(c,0,0,512,512);return Array.from(g.getImageData(x,y,1,1).data).slice(0,3)},{x,y});
}
async function stroke(page:Page,x:number,y:number,touch=false,cancel=false){
 const b=(await page.getByLabel('Cutout painting surface',{exact:true}).boundingBox())!;
 const q={x:b.x+x/512*b.width,y:b.y+y/512*b.height};
 if(touch){
  const c=await page.context().newCDPSession(page);
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...q,id:1}]});
  await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:q.x+2,y:q.y+1,id:1}]});
  await c.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await c.detach();
 }else{await page.mouse.move(q.x,q.y);await page.mouse.down();await page.mouse.move(q.x+2,q.y+1);if(cancel)await page.keyboard.press('Escape');await page.mouse.up()}
}
async function save(page:Page){
 if(await page.getByRole('dialog',{name:'Manual cutout',exact:true}).isVisible())await page.getByRole('button',{name:'Done',exact:true}).click();
 const close=page.getByRole('button',{name:'Close inspector',exact:true});if(await close.isVisible())await close.click();
 await page.getByLabel('File actions',{exact:true}).click();const pending=page.waitForEvent('download');
 await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();const parts:Buffer[]=[];
 for await(const c of await(await pending).createReadStream())parts.push(c as Buffer);return JSON.parse(Buffer.concat(parts).toString());
}
for(const width of [390,768,1366]){
 test.describe(`manual cutout ${width}`,()=>{test.use({hasTouch:width<1200,isMobile:width<1200});test('erase/restore changes real portrait pixels; atomic undo, cancellation and Save/Open preserve source',async({page},info)=>{
  test.setTimeout(5*60_000);const background=await open(page,width);
  const source=await sample(page,425,80),face=await sample(page,230,120),surface=page.getByLabel('Cutout painting surface',{exact:true});
  const b=(await surface.boundingBox())!;expect(b.width/b.height).toBeCloseTo(1,3);
  await range(page,'Brush size',100);
  await range(page,'Brush hardness',1);
  await stroke(page,425,80,width<1200);
  await expect.poll(()=>sample(page,425,80)).toEqual(background);
  expect(await sample(page,230,120)).toEqual(face);
  await page.getByRole('button',{name:'Undo cutout edit',exact:true}).click();
  await expect.poll(()=>sample(page,425,80)).toEqual(source);
  await page.getByRole('button',{name:'Redo cutout edit',exact:true}).click();
  await expect.poll(()=>sample(page,425,80)).toEqual(background);
  await page.getByRole('button',{name:'Restore',exact:true}).click();await stroke(page,425,80,width<1200);
  await expect.poll(()=>sample(page,425,80)).toEqual(source);
  await page.getByRole('button',{name:'Erase',exact:true}).click();await stroke(page,230,120,width<1200,true);
  expect(await sample(page,230,120)).toEqual(face);
  await range(page,'Cutout feather',4);await range(page,'Cutout edge',-2);
  // Native dialog traps focus and makes editor chrome unreachable while painting.
  await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.closest('dialog')?.getAttribute('aria-labelledby'))).toBe('cutout-title');
  const buttons=await page.locator('.brush-cutout button').evaluateAll(xs=>xs.map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height})));
  for(const q of buttons){expect(q.w).toBeGreaterThanOrEqual(44);expect(q.h).toBeGreaterThanOrEqual(44)}
  const data=await save(page);expect(data.layers[0].src).toBe(portraitScene().layers[0].src);
  const mask=data.layers[0].masks[0];expect(mask.brush.strokes).toHaveLength(2);expect(mask.featherX).toBe(4);expect(mask.expansion).toBe(-2);
  await importScene(page,data);
  // Compare the same native-resolution working surface, not a differently
  // downsampled dock preview after closing the modal.
  await page.getByRole('button',{name:'Select layer Eileen Collins',exact:true}).click();
  await page.getByRole('button',{name:width<700?'Inspector':'Properties',exact:true}).click();
  await page.getByRole('button',{name:'Manual cutout',exact:true}).click();
  await expect.poll(()=>sample(page,230,120)).toEqual(face);
  expect((await save(page)).layers[0].masks[0]).toEqual(mask);
  await info.attach('manual-cutout-save-roundtrip',{body:JSON.stringify({width,source,face,mask},null,2),contentType:'application/json'});
 });});
}
test('real subject cutout preserves face, removes background and exports matching transparent PNG',async({page},info)=>{
 test.setTimeout(5*60_000);
 await page.setViewportSize({width:1366,height:768});await importScene(page,portraitScene(true),true);
 for(const channel of await sample(page,425,80))expect(channel).toBeLessThan(30);
 await page.getByRole('button',{name:'Export',exact:true}).click();
 await page.getByLabel('Transparent',{exact:true}).check();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Current frame PNG',exact:true}).click();
 const chunks:Buffer[]=[];for await(const c of await(await pending).createReadStream())chunks.push(c as Buffer);
 const uri='data:image/png;base64,'+Buffer.concat(chunks).toString('base64');
 const result=await page.evaluate(async src=>{const i=new window.Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d')!;g.drawImage(i,0,0);const p=(x:number,y:number)=>Array.from(g.getImageData(Math.floor(x/512*i.width),Math.floor(y/512*i.height),1,1).data);return{width:i.width,height:i.height,face:p(230,120),background:p(425,80)}},uri);
 expect(result.background[3]).toBe(0);expect(result.face[3]).toBe(255);expect(result.width).toBe(512);
 await info.attach('manual-cutout-transparent-export',{body:JSON.stringify(result,null,2),contentType:'application/json'});
});
test.describe('touch gesture arbitration',()=>{test.use({hasTouch:true,isMobile:true});test('second pointer cancels the draft; zoom/pan and Mask view never edit saved strokes',async({page})=>{
 test.setTimeout(5*60_000);await open(page,390);
 const surface=page.getByLabel('Cutout painting surface',{exact:true}),b=(await surface.boundingBox())!,c=await page.context().newCDPSession(page);
 const one={x:b.x+b.width*.4,y:b.y+b.height*.35,id:1},two={x:b.x+b.width*.7,y:b.y+b.height*.6,id:2};
 await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[one]});
 await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...one,x:one.x+15}]});
 await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[one,two]});
 await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
 await page.getByLabel('Cutout view',{exact:true}).selectOption('mask');
 await expect(page.locator('.mask-view')).toBeVisible();
 await page.getByRole('button',{name:'Zoom cutout in',exact:true}).click();
 await expect(page.getByRole('button',{name:'Fit cutout view',exact:true})).toHaveText('150%');
 await page.getByRole('button',{name:'Pan',exact:true}).click();
 const start=(await surface.boundingBox())!,pan=await page.context().newCDPSession(page),q={x:Math.max(100,start.x+start.width*.4),y:Math.max(200,start.y+start.height*.4),id:1};
 await pan.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[q]});
 await pan.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...q,x:q.x-40,y:q.y-30}]});
 await pan.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pan.detach();
 expect(await page.locator('.cutout-stage').evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);
 expect((await save(page)).layers[0].masks[0].brush.strokes).toEqual([]);
});});
test('brush creation preserves earlier paths; locks also restore safely through Undo',async({page})=>{
 test.setTimeout(5*60_000);
 const scene=portraitScene(),path={...portraitScene(true).layers[0].masks[0],brush:undefined,featherX:0,featherY:0,expansion:0,points:[[100,100],[380,100],[380,420],[100,420]].map(([x,y])=>({x,y,ix:0,iy:0,ox:0,oy:0}))};
 scene.layers[0].masks=[path];await open(page,1366,scene);
 const data=await save(page);expect(data.layers[0].masks).toHaveLength(2);expect(data.layers[0].masks[1].mode).toBe('intersect');
 const locked=portraitScene(true);locked.layers[0].locked=true;await importScene(page,locked);
 await page.getByRole('button',{name:'Select layer Eileen Collins',exact:true}).click();
 await page.getByRole('button',{name:'Properties',exact:true}).click();
 await expect(page.getByRole('button',{name:'Manual cutout',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Toggle layer lock',exact:true}).click();
 await page.getByRole('button',{name:'Manual cutout',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Manual cutout',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Undo cutout edit',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Manual cutout',exact:true})).toBeHidden();
 await expect(page.getByRole('button',{name:'Manual cutout',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Toggle layer lock',exact:true})).toBeFocused();
 expect((await save(page)).layers[0].locked).toBe(true);
});
test('a static manual cutout also survives seeking real locally imported video',async({page})=>{
 test.setTimeout(5*60_000);await page.goto('/');
 const scene=portraitScene();
 const src=await page.evaluate(async src=>{
  const image=new window.Image();image.src=src;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
  const stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks:Blob[]=[];
  rec.ondataavailable=e=>chunks.push(e.data);
  const done=new Promise<Blob>(resolve=>rec.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'})));
  rec.start();(stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack).requestFrame();
  await new Promise(resolve=>setTimeout(resolve,400));rec.stop();const blob=await done;stream.getTracks().forEach(t=>t.stop());
  return await new Promise<string>(resolve=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.readAsDataURL(blob)});
 },scene.layers[0].src);
 scene.layers[0].src=src;scene.layers[0].kind='video';
 const background=await open(page,1366,scene);await range(page,'Brush size',100);await range(page,'Brush hardness',1);
 await stroke(page,425,80);await expect.poll(()=>sample(page,425,80)).toEqual(background);
 await page.getByRole('button',{name:'Done',exact:true}).click();
 for(let i=0;i<5;i++)await page.getByRole('button',{name:'Next frame',exact:true}).click();
 expect(await sample(page,425,80)).toEqual(background);
 const data=await save(page);expect(data.layers[0].kind).toBe('video');expect(data.layers[0].src).toBe(src);expect(data.layers[0].masks[0].brush.strokes).toHaveLength(1);
});
