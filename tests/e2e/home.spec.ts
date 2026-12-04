import {test,expect,type Page} from '@playwright/test';
import {sceneMaskGlow,sceneSpatial,sceneAnimation30,encodeScene} from './scenes';

const sizes=[{width:390,height:844},{width:768,height:1024},{width:1024,height:768},{width:1366,height:768}];
async function home(page:Page){await page.goto('/');await expect(page.getByRole('button',{name:'New project',exact:true})).toBeEnabled()}
async function create(page:Page,name='First cut'){
  await page.getByRole('button',{name:'New project',exact:true}).click();
  await page.getByRole('dialog',{name:'New project',exact:true}).getByLabel('Name',{exact:true}).fill(name);
  await page.getByRole('button',{name:'Create project',exact:true}).click();
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}
async function back(page:Page){await page.getByRole('button',{name:'Back to projects',exact:true}).click();await expect(page.locator('.library-home')).toBeVisible()}
async function importDocument(page:Page,document:unknown){
  await page.getByLabel('Open project file',{exact:true}).setInputFiles({name:'fixture.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(document))});
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
}
async function entries(page:Page){
  return page.evaluate(()=>new Promise<any[]>((resolve,reject)=>{
    const r=indexedDB.open('flint-library',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('jobs').objectStore('jobs').getAll();q.onsuccess=()=>{resolve(q.result);db.close()};q.onerror=()=>reject(q.error)};
  }));
}
for(const view of sizes)test(`Home and creation reflow without overflow at ${view.width}x${view.height}`,async({page})=>{
  await page.setViewportSize(view);await home(page);
  await expect(page.getByRole('heading',{name:'No projects yet',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Open / import',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
  expect(await page.locator('body').innerText()).not.toContain('Flint');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
  await create(page,'Portrait / a long working title for a small screen');
  await back(page);
  await page.getByLabel('Actions for Portrait / a long working title for a small screen',{exact:true}).click();
  await page.getByRole('button',{name:'Rename',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Rename project',exact:true});
  const box=await dialog.boundingBox();expect(box!.width).toBeLessThanOrEqual(view.width-30);
  expect(box!.height).toBeLessThanOrEqual(view.height-30);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(view.width);
});
test('create, autosave, reload and reopen retain text, settings and truthful status',async({page})=>{
  await home(page);await create(page,'Workshop edit');
  await page.getByTitle('Add element',{exact:true}).click();
  await page.locator('.add-popover').getByRole('button',{name:'Text',exact:true}).click();
  await page.locator('.right-panel textarea').fill('A retained title');
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  const first=(await entries(page))[0];expect(first.document.layers[0].text).toBe('A retained title');
  await back(page);
  const image=page.locator('.library-thumbnail img');await expect(image).toBeVisible();
  expect(await image.evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
  await page.reload();await expect(page.getByRole('heading',{name:'Projects',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Open Workshop edit',exact:true}).click();
  await page.locator('.track-name').first().click();
  await expect(page.locator('.right-panel textarea')).toHaveValue('A retained title');
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
});
test('rename, independent duplication, search, sorting and confirmed deletion use real records',async({page})=>{
  await home(page);await create(page,'Zulu');await back(page);
  await page.getByLabel('Actions for Zulu',{exact:true}).click();await page.getByRole('button',{name:'Duplicate',exact:true}).click();
  await expect(page.locator('.library-item')).toHaveCount(2);
  await page.getByLabel('Actions for Zulu copy',{exact:true}).click();await page.getByRole('button',{name:'Rename',exact:true}).click();
  await page.getByRole('dialog').getByLabel('Name',{exact:true}).fill('Alpha');
  await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.getByLabel('Sort projects',{exact:true}).selectOption('name');
  await expect(page.locator('.library-item-name').first()).toHaveText('Alpha');
  await page.getByLabel('Sort projects',{exact:true}).selectOption('oldest');
  await expect(page.locator('.library-item-name').first()).toHaveText('Zulu');
  await page.getByLabel('Sort projects',{exact:true}).selectOption('modified');
  await expect(page.locator('.library-item-name').first()).toHaveText('Alpha');
  await page.getByLabel('Search projects',{exact:true}).fill('missing');await expect(page.getByText('No matching projects',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Clear search',exact:true}).click();
  await page.getByLabel('Actions for Alpha',{exact:true}).click();await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.locator('.library-item')).toHaveCount(2);
  await page.getByLabel('Actions for Alpha',{exact:true}).click();await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('button',{name:'Delete permanently',exact:true}).click();await expect(page.locator('.library-item')).toHaveCount(1);
  const remaining=await entries(page);expect(remaining[0].document.name).toBe('Zulu');
  await page.reload();await expect(page.locator('.library-item')).toHaveCount(1);
});
test('Settings persist defaults without modifying existing compositions',async({page})=>{
  await home(page);await create(page,'Original');await back(page);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('dialog').getByLabel('Width',{exact:true}).fill('1080');
  await page.getByRole('dialog').getByLabel('Height',{exact:true}).fill('1920');
  await page.getByRole('dialog').getByLabel('Frame rate',{exact:true}).selectOption('24');
  await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();await expect(page.getByRole('button',{name:'New project',exact:true})).toBeEnabled();await create(page,'Vertical');
  await back(page);const saved=await entries(page);
  expect(saved.find(e=>e.document.name==='Original').document.width).toBe(1920);
  expect(saved.find(e=>e.document.name==='Vertical').document).toMatchObject({width:1080,height:1920,fps:24});
});
test('legacy autosave migrates once, including empty compositions, and deletion does not resurrect it',async({page})=>{
  await page.addInitScript(async()=>{
    await new Promise<void>((resolve,reject)=>{
      const r=indexedDB.open('flint-workspace',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects');r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{const db=r.result,tx=db.transaction('projects','readwrite');tx.objectStore('projects').put({name:'Legacy empty',width:1280,height:720,fps:25,duration:6,layers:[],transitions:[]},'autosave');tx.oncomplete=()=>{db.close();resolve()}};
    });
  });
  await home(page);await expect(page.getByRole('button',{name:'Open Legacy empty',exact:true})).toBeVisible();
  await page.getByLabel('Actions for Legacy empty',{exact:true}).click();await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('button',{name:'Delete permanently',exact:true}).click();await expect(page.getByText('No projects yet',{exact:true})).toBeVisible();await page.reload();
  await expect(page.getByText('No projects yet',{exact:true})).toBeVisible();
});
test('valid import is a separate document; invalid imports leave the library intact',async({page})=>{
  await home(page);await importDocument(page,sceneMaskGlow);await back(page);
  await page.getByLabel('Open project file',{exact:true}).setInputFiles({name:'broken.flint',mimeType:'application/json',buffer:Buffer.from('{"layers":"bad"}')});
  await expect(page.getByRole('alert')).toContainText('Could not open file');
  expect((await entries(page)).length).toBe(1);
  await importDocument(page,{...sceneSpatial,name:'Second document'});await back(page);
  expect((await entries(page)).length).toBe(2);
});
test('expired media is disclosed and relink preserves source editing metadata and undo',async({page})=>{
  await home(page);
  const layer={...sceneMaskGlow.layers[0],kind:'image',src:'blob:http://127.0.0.1:4173/expired',fileName:'lost.png',keys:[{frame:3,x:960,y:540,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,opacity:1}]};
  await importDocument(page,{...sceneMaskGlow,name:'Recoverable',layers:[layer]});
  const warning=page.getByRole('button',{name:'1 missing media',exact:true});await expect(warning).toBeVisible();await warning.click();
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="red"/></svg>';
  await page.getByLabel('Relink lost.png',{exact:true}).setInputFiles({name:'restored.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
  await expect(warning).toHaveCount(0);await expect(page.locator('.save-status')).toHaveText('Saved locally');
  const doc=(await entries(page))[0].document;
  expect(doc.layers[0]).toMatchObject({fileName:'restored.svg',keys:layer.keys,masks:layer.masks,effects:layer.effects,start:layer.start,duration:layer.duration});
  await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(warning).toBeVisible();
});
test('failed saves are never labelled saved; retry persists the latest draft',async({page})=>{
  await home(page);await create(page,'Quota test');await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.put;(window as any).restorePut=()=>{IDBObjectStore.prototype.put=original};
    IDBObjectStore.prototype.put=function(...args:Parameters<IDBObjectStore['put']>){if(this.name==='jobs')throw new DOMException('Test storage is full','QuotaExceededError');return original.apply(this,args)};
  });
  await page.getByLabel('Composition name',{exact:true}).fill('Unsaved draft');
  await expect(page.locator('.save-status')).toHaveText('Not saved');
  await expect(page.getByRole('alert')).toContainText('Local save failed');
  expect((await entries(page))[0].document.name).toBe('Quota test');
  await page.evaluate(()=>(window as any).restorePut());await page.getByRole('button',{name:'Retry save',exact:true}).click();
  await expect(page.locator('.save-status')).toHaveText('Saved locally');await back(page);
  await expect(page.getByRole('button',{name:'Open Unsaved draft',exact:true})).toBeVisible();
});
test('unavailable IndexedDB is recoverable rather than a false empty library',async({page})=>{
  await page.addInitScript(()=>{
    const original=indexedDB.open.bind(indexedDB);(window as any).restoreOpen=()=>{indexedDB.open=original};
    indexedDB.open=()=>{throw new DOMException('Disabled for test','SecurityError')};
  });
  await page.goto('/');await expect(page.getByRole('alert')).toContainText('Local library unavailable');
  await expect(page.getByRole('button',{name:'New project',exact:true})).toBeDisabled();
  await page.evaluate(()=>(window as any).restoreOpen());await page.getByRole('button',{name:'Retry library',exact:true}).click();
  await expect(page.getByRole('button',{name:'New project',exact:true})).toBeEnabled();
});
test('library keyboard focus and reduced motion use shared accessible states',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});await home(page);
  const createButton=page.getByRole('button',{name:'New project',exact:true});await createButton.focus();
  expect(await createButton.evaluate(el=>getComputedStyle(el).outlineWidth)).toBe('2px');
  await page.keyboard.press('Enter');await expect(page.getByRole('dialog',{name:'New project',exact:true})).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.getByRole('dialog').evaluate(el=>el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');await expect(createButton).toBeFocused();
});

test('navigation never discards edits made while a local transaction is completing',async({page})=>{
  await home(page);await create(page,'Before navigation');await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await page.evaluate(()=>{
    const original=IDBDatabase.prototype.transaction;
    (window as any).restoreTransaction=()=>{IDBDatabase.prototype.transaction=original};
    IDBDatabase.prototype.transaction=function(...args:Parameters<IDBDatabase['transaction']>){
      const tx=original.apply(this,args);
      if(this.name==='flint-library'&&args[1]==='readwrite')Object.defineProperty(tx,'oncomplete',{set(fn){tx.addEventListener('complete',event=>{setTimeout(()=>fn?.call(tx,event),400)})}});
      return tx;
    };
  });
  await page.getByRole('button',{name:'Back to projects',exact:true}).click();
  await page.getByLabel('Composition name',{exact:true}).fill('Latest during save');
  await expect(page.locator('.save-status')).toHaveText('Saved locally');
  await expect(page.locator('.library-home')).toHaveCount(0);
  await page.evaluate(()=>(window as any).restoreTransaction());await back(page);
  await expect(page.getByRole('button',{name:'Open Latest during save',exact:true})).toBeVisible();
});
