import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
let harness:string;
test.beforeAll(async()=>{const b=await build({stdin:{contents:"export * as THREE from 'three';export {FlintCompositor} from './src/compositor';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'LensHarness',write:false});harness=b.outputFiles[0].text});
test('camera depth controls blur actual GPU pixels while focus and disabled mode stay sharp',async({page})=>{
 await page.route('**/lens-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));await page.goto('/lens-harness');await page.addScriptTag({content:harness});
 const result=await page.evaluate(()=>{
 const {THREE:T,FlintCompositor}=(window as any).LensHarness;
 const renderer=new T.WebGLRenderer({alpha:true});renderer.setSize(256,256);const comp=new FlintCompositor(renderer);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.1,100);camera.position.z=5;camera.updateMatrixWorld();
 const pixels=new Uint8Array(128*128*4);for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,v=((x>>2)+(y>>2))%2?255:0;pixels.set([v,v,v,255],i)}
 const tex=new T.DataTexture(pixels,128,128);tex.needsUpdate=true;tex.minFilter=tex.magFilter=T.NearestFilter;
 const mesh=new T.Mesh(new T.PlaneGeometry(4,4),new T.MeshBasicMaterial({map:tex}));scene.add(mesh);
 const render=(focus?:number)=>{comp.render({scene,camera,width:256,height:256,offscreen:true,background:'#000',items:[{type:'layer',id:'plane',objects:[mesh]}],dof:focus===undefined?undefined:{focusDistance:focus,focusRange:1,blurRadius:32}});return comp.readPixels().data as Uint8Array};
 const baseline=render(),focused=render(5),blurred=render(2),disabled=render();
 const difference=(a:Uint8Array,b:Uint8Array)=>{let n=0;for(let i=0;i<a.length;i+=4)n+=Math.abs(a[i]-b[i]);return n/(a.length/4)};
 const result={focusDiff:difference(baseline,focused),blurDiff:difference(baseline,blurred),disableDiff:difference(baseline,disabled),opaque:blurred.every((v,i)=>i%4!==3||v===255)};
 comp.dispose();tex.dispose();mesh.geometry.dispose();mesh.material.dispose();renderer.dispose();return result;
 });
 expect(result.focusDiff).toBeLessThan(2);expect(result.blurDiff).toBeGreaterThan(8);expect(result.disableDiff).toBeLessThan(1);expect(result.opaque).toBe(true);
});
