import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
let harness:string;
test.beforeAll(async()=>{
 const code=await build({stdin:{contents:"export * as THREE from 'three';export {FlintCompositor} from './src/compositor';export {createEffect,effectVector,hexColor} from './src/effects';export {BATCH_EFFECTS} from './src/effectLibraryBatch';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'BatchTest',write:false});
 harness=code.outputFiles[0].text;
});
test('second batch: every exposed control changes production-compositor pixels, alpha stays bounded and resources dispose',async({page},info)=>{
 // One renderer, real compositor passes; bounded for software-rendered hosted CI.
 test.setTimeout(20*60_000);
 await page.route('**/batch-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('/batch-harness');await page.addScriptTag({content:harness});
 const results=await page.evaluate(()=>{
  const {THREE:T,FlintCompositor,BATCH_EFFECTS,createEffect,effectVector,hexColor}=(window as any).BatchTest;
  const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});renderer.setSize(96,64);
  const comp=new FlintCompositor(renderer),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
  const data=new Uint8Array(96*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<96;x++){
   const at=(y*96+x)*4;
   data[at]=x/95*255;data[at+1]=y/63*255;data[at+2]=(x>55&&y<42)?240:38;
   data[at+3]=x<8||x>87||y<6||y>57?0:128;
  }
  const texture=new T.DataTexture(data,96,64);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:texture,transparent:true}));scene.add(mesh);
  const render=(fx:any,shader:number)=>{
   const v=effectVector(fx,0),color=hexColor(fx.params.keyColor);
   const effects={count:1,key:JSON.stringify(fx),types:[shader,...Array(15).fill(0)],params:Array.from({length:16},(_,i)=>new T.Vector4(...(i===0?v:[0,0,0,0]))),colors:Array.from({length:16},()=>new T.Vector3(...color))};
   comp.render({scene,camera,width:96,height:64,background:null,offscreen:true,items:[{type:'layer',id:'art',objects:[mesh],effects}]});
   return Array.from(comp.readPixels().data) as number[];
  };
  const difference=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length,rows=[];
  for(const def of BATCH_EFFECTS){
   const fx=createEffect(def.id),base=render(fx,def.shader),params=[];
   for(const p of def.params){
    const changed=structuredClone(fx);
    changed.params[p.key]=p.type==='color'?'#38b4e9':p.max;
    const output=render(changed,def.shader);
    params.push({key:p.key,delta:difference(base,output)});
   }
   const alpha=base.filter((_,i)=>i%4===3);
   rows.push({id:def.id,params,maxAlpha:Math.max(...alpha),corner:base[3],targets:comp.stats.targets,textures:renderer.info.memory.textures,remaps:def.shader>=46&&def.shader<=53});
  }
  const before=renderer.info.memory.textures;comp.dispose();const after=renderer.info.memory.textures;
  mesh.geometry.dispose();mesh.material.dispose();texture.dispose();renderer.dispose();
  return{rows,before,after};
 });
 expect(results.rows).toHaveLength(32);
 for(const row of results.rows){
  for(const p of row.params)expect(p.delta,row.id+'/'+p.key+' works').toBeGreaterThan(.1);
  expect(row.maxAlpha,row.id+' does not invent opacity').toBeLessThanOrEqual(129);
  if(!row.remaps)expect(row.corner,row.id+' transparent corner').toBe(0);
  expect(row.targets,row.id).toBe(6);
 }
 // The input texture is caller-owned; six lazily allocated compositor textures dispose.
 expect(results.before-results.after).toBeGreaterThanOrEqual(5);
 expect(results.after).toBe(1);
 await info.attach('batch-all-parameter-alpha-resources',{body:JSON.stringify(results,null,2),contentType:'application/json'});
});
