import {test,expect,type Page} from '@playwright/test';
import {sceneSpatial,encodeScene} from './scenes';
import {createCameraMove,type CameraMove} from '../../src/cameraMotion';
const distance=1080/(2*Math.tan(Math.PI/8));
const cam={...sceneSpatial.layers[2],id:'camera',name:'Camera',z:distance};
export const cameraScene={...sceneSpatial,name:'Spatial study',layers:[
 {...sceneSpatial.layers[0],id:'back',x:760,y:460,z:-250,scale:1.6,color:'#237f9d'},
 {...sceneSpatial.layers[0],id:'middle',x:1190,y:560,z:0,scale:1.1,color:'#c18145'},
 {...sceneSpatial.layers[1],id:'front',x:940,y:600,z:260,scale:.75,color:'#ede2c4'},
 cam
]};
async function boot(page:Page,camera:any=cam){
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/?project='+encodeScene({...cameraScene,layers:[...cameraScene.layers.slice(0,-1),camera]}));
 await expect(page.locator('canvas.spatial-live')).toBeVisible();await page.waitForTimeout(450);
}
export async function pixels(page:Page){
 return page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement)=>{
  const t=document.createElement('canvas');t.width=120;t.height=68;const g=t.getContext('2d')!;
  g.drawImage(c,0,0,120,68);return Array.from(g.getImageData(0,0,120,68).data);
 });
}
const delta=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
export async function save(page:Page){
 const close=page.getByRole('dialog',{name:'Inspector',exact:true}).getByRole('button',{name:'Close inspector',exact:true});
 if(await close.isVisible())await close.click();
 await page.getByLabel('File actions',{exact:true}).click();
 const pending=page.waitForEvent('download');await page.locator('.file-menu-items').getByRole('button',{name:'Save',exact:true}).click();
 const stream=await(await pending).createReadStream(),chunks:Buffer[]=[];for await(const c of stream)chunks.push(c as Buffer);
 return JSON.parse(Buffer.concat(chunks).toString());
}
test('lens zoom and dolly produce different depth/parallax rather than the same camera distance',async({page})=>{
 await boot(page,{...cam,zoom:2});const lens=await pixels(page);
 await boot(page,{...cam,z:distance/2,zoom:1});expect(delta(lens,await pixels(page))).toBeGreaterThan(.5);
});
test('camera fields display the evaluated key and editing changes that key',async({page})=>{
 await boot(page,{...cam,fov:45,keys:[{...cam,frame:0,fov:30},{...cam,frame:60,fov:60}]});
 await page.getByRole('button',{name:'Select layer Camera',exact:true}).click();
 await page.getByRole('button',{name:'Properties',exact:true}).click();
 await expect(page.getByLabel('Field of view',{exact:true})).toHaveValue('30');
 await page.getByLabel('Field of view',{exact:true}).fill('52');
 expect((await save(page)).layers.find((l:any)=>l.id==='camera').keys.find((k:any)=>k.frame===0).fov).toBe(52);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await save(page)).layers.find((l:any)=>l.id==='camera').keys.find((k:any)=>k.frame===0).fov).toBe(30);
});
test.describe('phone toast',()=>{
 test.use({hasTouch:true,isMobile:true});
 test('open feedback never covers contextual tool labels',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/?project='+encodeScene(cameraScene));
  await expect(page.locator('.library-notice')).toBeVisible();
  const toast=(await page.locator('.library-notice').boundingBox())!,tools=(await page.locator('.phone-context').boundingBox())!;
  console.log({toast,tools});
  expect(toast.y+toast.height).toBeLessThanOrEqual(tools.y-4);
 });
});
test('seven movement presets render distinct temporal and parameterized output',async({page},info)=>{
 test.setTimeout(120000);
 const all:CameraMove[]=['orbit','dolly','truck','pedestal','pan','tilt','roll'];
 await boot(page);const base=await pixels(page),outputs:{id:string;mid:number[];end:number[];sourceDelta:number;timeDelta:number;parameterDelta:number}[]=[];
 const render=async(move:CameraMove,amount:number)=>{
  const keys=createCameraMove(cam,move,{width:1920,height:1080,start:0,duration:30,amount});
  await boot(page,{...cam,keys});
  await page.locator('.ruler').click({position:{x:60,y:20}});await page.waitForTimeout(120);const mid=await pixels(page);
  await page.locator('.ruler').click({position:{x:120,y:20}});await page.waitForTimeout(120);return{mid,end:await pixels(page)};
 };
 for(const id of all){
  const out=await render(id,30),variant=await render(id,15);
  const sourceDelta=delta(base,out.mid),timeDelta=delta(out.mid,out.end),parameterDelta=delta(out.mid,variant.mid);
  expect(sourceDelta,id+' moves the image').toBeGreaterThan(.15);
  expect(timeDelta,id+' changes over time').toBeGreaterThan(.15);
  expect(parameterDelta,id+' amount changes output').toBeGreaterThan(.15);
  for(const prior of outputs)expect(delta(out.mid,prior.mid)+delta(out.end,prior.end),`${id} differs from ${prior.id}`).toBeGreaterThan(.3);
  outputs.push({id,...out,sourceDelta,timeDelta,parameterDelta});
 }
 await info.attach('verified-camera-moves',{contentType:'application/json',body:JSON.stringify({count:outputs.length,moves:outputs.map(({mid,end,...rest})=>rest)},null,2)});
});
test('Apply writes editable ordinary keys, preserves outside keys, and undo/reopen/locks remain real',async({page})=>{
 const outside={...cam,frame:100,x:1100};
 await boot(page,{...cam,keys:[outside]});
 await page.getByRole('button',{name:'Select layer Camera',exact:true}).click();
 await page.getByRole('button',{name:'Properties',exact:true}).click();
 await page.getByLabel('Movement',{exact:true}).selectOption('truck');
 await page.getByLabel('Duration (s)',{exact:true}).fill('1');
 await page.getByLabel('Distance (% height)',{exact:true}).fill('25');
 await page.getByRole('button',{name:'Apply camera move',exact:true}).click();
 let data=await save(page),saved=data.layers.find((l:any)=>l.id==='camera');
 expect(saved.keys).toHaveLength(32);expect(saved.keys.at(-1)).toEqual(outside);
 expect(saved.keys.find((k:any)=>k.frame===30).x-saved.keys[0].x).toBeCloseTo(270);
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 expect((await save(page)).layers.find((l:any)=>l.id==='camera').keys).toEqual([outside]);
 await page.getByRole('button',{name:'Redo',exact:true}).click();
 data=await save(page);
 await page.goto('/?project='+encodeScene(data));await expect(page.locator('canvas.spatial-live')).toBeVisible();
 await page.getByRole('button',{name:'Select layer Camera',exact:true}).click();
 await page.getByRole('button',{name:'Properties',exact:true}).click();
 await expect(page.locator('.graph-point')).toHaveCount(32);
 await page.getByLabel('X',{exact:true}).fill('1200');
 expect((await save(page)).layers.find((l:any)=>l.id==='camera').keys[0].x).toBe(1200);
 await page.getByRole('button',{name:'Lock Camera',exact:true}).click();
 await expect(page.getByRole('button',{name:'Apply camera move',exact:true})).toBeDisabled();
 await expect(page.getByLabel('Field of view',{exact:true})).toBeDisabled();
});
for(const[width,height]of [[390,844],[768,1024],[1366,768]]){
 test.describe(`${width}px camera arrangement`,()=>{test.use({hasTouch:width<1200,isMobile:width<1200});test(`camera controls fit and apply through the real ${width}px arrangement`,async({page})=>{
  await page.setViewportSize({width,height});await page.goto('/?project='+encodeScene(cameraScene));
  await page.getByRole('button',{name:'Select layer Camera',exact:true})[width<1200?'tap':'click']();
  await page.getByRole('button',{name:width<700?'Inspector':'Properties',exact:true})[width<1200?'tap':'click']();
  await page.getByLabel('Movement',{exact:true}).selectOption('roll');
  const apply=page.getByRole('button',{name:'Apply camera move',exact:true});await apply.scrollIntoViewIfNeeded();
  const box=(await apply.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
  await apply[width<1200?'tap':'click']();await expect(page.locator('.key-row').first()).toBeAttached();
  expect((await save(page)).layers.find((l:any)=>l.id==='camera').keys.length).toBeGreaterThan(2);
 });});
}
