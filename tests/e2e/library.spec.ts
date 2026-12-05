import {test,expect,type Page} from '@playwright/test';
import {build} from 'esbuild';
import {createEffect} from '../../src/effects';
import {libraryScene} from './library-fixture';
import {encodeScene} from './scenes';
let harness:string;
test.beforeAll(async()=>{
 const code=await build({stdin:{contents:"export * as THREE from 'three'; export {FlintCompositor} from './src/compositor'; export {EFFECTS,createEffect,effectVector,hexColor} from './src/effects'; export {LIBRARY_EFFECTS} from './src/effectLibrary';",resolveDir:process.cwd(),loader:'ts'},bundle:true,format:'iife',globalName:'LibraryTest',write:false});
 harness=code.outputFiles[0].text;
});
test('all twelve new effects preserve transparent readback and dispose bounded resources',async({page})=>{
 await page.route('**/library-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('/library-harness');await page.addScriptTag({content:harness});
 const results=await page.evaluate(()=>{
  const {THREE:T,FlintCompositor,LIBRARY_EFFECTS,createEffect,effectVector,hexColor}=(window as any).LibraryTest;
  const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});renderer.setSize(64,64);
  const comp=new FlintCompositor(renderer),scene=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#b34d88',transparent:true,opacity:.5}));scene.add(mesh);
  const rows=[];
  for(const def of LIBRARY_EFFECTS.filter((d:any)=>d.shader<=29)){
   const e=createEffect(def.id),v=effectVector(e,0),color=hexColor(e.params.keyColor);
   const effects={count:1,key:def.id,types:[def.shader,...Array(15).fill(0)],params:Array.from({length:16},(_,i)=>new T.Vector4(...(i===0?v:[0,0,0,0]))),colors:Array.from({length:16},()=>new T.Vector3(...color))};
   const options={scene,camera,width:64,height:64,background:null,offscreen:true,items:[{type:'layer',id:'a',objects:[mesh],effects}]};
   comp.render(options);comp.render(options);const px=comp.readPixels().data;
   rows.push({id:def.id,corner:px[3],center:px[(32*64+32)*4+3],targets:comp.stats.targets,textures:renderer.info.memory.textures});
  }
  const before=renderer.info.memory.textures;comp.dispose();const after=renderer.info.memory.textures;
  mesh.geometry.dispose();mesh.material.dispose();renderer.dispose();
  return{rows,before,after};
 });
 expect(results.rows).toHaveLength(12);
 for(const r of results.rows){expect(r.corner,r.id).toBe(0);expect(r.center,r.id).toBeGreaterThanOrEqual(127);expect(r.center,r.id).toBeLessThanOrEqual(129);expect(r.targets,r.id).toBe(6);expect(r.textures,r.id).toBe(5);}
 // Six reusable target objects; the unneeded pinned destination is lazily unallocated.
 expect(results.before).toBe(5);expect(results.after).toBe(0);
});
async function downloadJson(page:Page){
 const close=page.getByRole('dialog',{name:'Inspector',exact:true}).getByRole('button',{name:'Close inspector',exact:true});
 if(await close.isVisible())await close.click();
 await page.getByLabel('File actions',{exact:true}).click();
 const pending=page.waitForEvent('download');await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();
 const chunks:Buffer[]=[];for await(const c of await(await pending).createReadStream())chunks.push(c as Buffer);
 return JSON.parse(Buffer.concat(chunks).toString());
}
test('new procedural and lens operations obey noncommuting stack order and disabling',async({page})=>{
 const checker=createEffect('checker-pattern'),bulge=createEffect('bulge');
 const render=async(effects:any[])=>{
  await page.goto('/?project='+encodeScene(libraryScene(effects)));
  await expect(page.locator('canvas.spatial-live')).toBeVisible();await page.waitForTimeout(400);
  return page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement)=>{
   const t=document.createElement('canvas');t.width=96;t.height=54;const g=t.getContext('2d')!;
   g.drawImage(c,0,0,96,54);return Array.from(g.getImageData(0,0,96,54).data);
  });
 };
 const difference=(a:number[],b:number[])=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
 expect(difference(await render([checker,bulge]),await render([bulge,checker]))).toBeGreaterThan(.1);
 checker.enabled=false;
 expect(difference(await render([checker,bulge]),await render([bulge]))).toBeLessThan(.1);
});
test('new sampling/color stack retains its preview in actual current-frame PNG export',async({page})=>{
 const effects=[createEffect('color-tint'),createEffect('swirl'),createEffect('vignette'),createEffect('duotone'),createEffect('barrel-lens')];
 await page.goto('/?project='+encodeScene(libraryScene(effects)));await expect(page.locator('canvas.spatial-live')).toBeVisible();await page.waitForTimeout(500);
 const guides=page.getByRole('checkbox',{name:'Guides',exact:true});if(await guides.isChecked())await guides.uncheck();
 const before=await page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement)=>{
  const t=document.createElement('canvas');t.width=96;t.height=54;const g=t.getContext('2d')!;g.drawImage(c,0,0,96,54);return Array.from(g.getImageData(0,0,96,54).data);
 });
 await page.getByRole('button',{name:'Export',exact:true}).click();
 await page.locator('.render-settings input[type=number]').first().fill('320');await page.locator('.render-settings input[type=number]').nth(1).fill('180');
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Current frame PNG',exact:true}).click();
 const chunks:Buffer[]=[];for await(const c of await(await pending).createReadStream())chunks.push(c as Buffer);
 const png=Buffer.concat(chunks);expect(png.readUInt32BE(16)).toBe(320);expect(png.readUInt32BE(20)).toBe(180);
 const after=await page.evaluate(async data=>{
  const image=await createImageBitmap(await(await fetch('data:image/png;base64,'+data)).blob());
  const t=document.createElement('canvas');t.width=96;t.height=54;const g=t.getContext('2d')!;g.drawImage(image,0,0,96,54);return Array.from(g.getImageData(0,0,96,54).data);
 },png.toString('base64'));
 expect(before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length).toBeLessThan(3);
});
for(const[width,height]of [[390,844],[768,1024],[1366,768]]){
 test.describe(`${width}px library`,()=>{test.use({hasTouch:width<1200,isMobile:width<1200});test('new effects remain editable, keyed, saved and undoable through the real arrangement',async({page})=>{
  await page.setViewportSize({width,height});await page.goto('/?project='+encodeScene(libraryScene()));
  await page.getByRole('button',{name:'Select layer Color study',exact:true}).click();
  await page.getByRole('button',{name:width<700?'Inspector':'Properties',exact:true}).click();
  const select=page.locator('#inspector-panel .effect-add-select').first();
  await select.selectOption('vignette');
  const card=page.locator('.effect-card').filter({hasText:'Vignette'});await card.locator('.effect-card-title').click();
  const row=card.locator('.effect-param').filter({hasText:'Strength'});
  await row.getByTitle('Keyframe this parameter',{exact:true}).click();
  await row.locator('input').fill('.9');
  let data=await downloadJson(page);expect(data.layers[0].effects[0].keys[0].params.strength).toBe(.9);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect((await downloadJson(page)).layers[0].effects[0].keys[0].params.strength).toBe(.7);
  await page.getByRole('button',{name:'Redo',exact:true}).click();data=await downloadJson(page);
  await page.goto('/?project='+encodeScene(data));await expect(page.locator('canvas.spatial-live')).toBeVisible();
  expect((await downloadJson(page)).layers[0].effects).toEqual(data.layers[0].effects);
 });});
}
