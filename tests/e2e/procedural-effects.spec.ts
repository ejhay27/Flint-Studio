import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
test('procedural GPU effects render and evolve with time',async({page})=>{
 test.setTimeout(180000);
 const b=await build({stdin:{contents:"export * as THREE from 'three';export {FlintCompositor} from './src/compositor';export {createEffect,effectVector,hexColor} from './src/effects';export {PROCEDURAL_EFFECTS} from './src/proceduralEffects';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'ProcTest',write:false});
 await page.route('**/proc-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto('/proc-harness');await page.addScriptTag({content:b.outputFiles[0].text});
 const results=await page.evaluate(()=>{
 const {THREE:T,FlintCompositor,PROCEDURAL_EFFECTS,createEffect,effectVector,hexColor}=(window as any).ProcTest;
 const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});renderer.setSize(64,48);
 const comp=new FlintCompositor(renderer),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
 const data=new Uint8Array(64*48*4);for(let y=0;y<48;y++)for(let x=0;x<64;x++)data.set([x*4,y*5,(x+y)*2,x<4||x>59?0:255],(y*64+x)*4);
 const tex=new T.DataTexture(data,64,48);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:tex,transparent:true}));scene.add(mesh);
 const rows=[];for(const d of PROCEDURAL_EFFECTS){const fx=createEffect(d.id),render=(time:number)=>{const params=Array.from({length:16},(_,i)=>new T.Vector4(...(i? [0,0,0,0]:effectVector(fx,0)))),colors=Array.from({length:16},()=>new T.Vector3(...hexColor(fx.params.keyColor)));comp.render({scene,camera,width:64,height:48,background:null,offscreen:true,items:[{type:'layer',id:'art',objects:[mesh],effects:{count:1,key:d.id,types:[d.shader,...Array(15).fill(0)],params,colors,frame:time}}]});return comp.readPixels()?.data};const a=render(0),b=render(1.4);rows.push({id:d.id,valid:!!a&&!!b,delta:a&&b?a.reduce((sum:number,v:number,i:number)=>sum+Math.abs(v-b[i]),0):0,errors:[...comp.stats.shaderErrors]})}
 comp.dispose();mesh.geometry.dispose();mesh.material.dispose();tex.dispose();renderer.dispose();return rows});
 expect(results).toHaveLength(8);for(const r of results){expect(r.valid,r.id).toBe(true);expect(r.errors,r.id).toEqual([]);expect(r.delta,r.id).toBeGreaterThan(0)}
});
