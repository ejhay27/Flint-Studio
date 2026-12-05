import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
let harness:string;
test.beforeAll(async()=>{const b=await build({stdin:{contents:"export * as THREE from 'three';export {FlintCompositor} from './src/compositor';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'LutHarness',write:false});harness=b.outputFiles[0].text});
test('custom CUBE LUT samples real texture values in the compositor and preserves alpha',async({page})=>{
 await page.route('**/lut-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('/lut-harness');await page.addScriptTag({content:harness});
 const result=await page.evaluate(()=>{
 const {THREE:T,FlintCompositor}=(window as any).LutHarness;
 const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});renderer.setSize(32,32);
 const comp=new FlintCompositor(renderer),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({color:'#404080',transparent:true,opacity:.5}));scene.add(mesh);
 const identity='LUT_3D_SIZE 2\n'+Array.from({length:8},(_,i)=>[(i&1),(i>>1)&1,(i>>2)&1].join(' ')).join('\n');
 const solid='LUT_3D_SIZE 2\n'+Array(8).fill('1 0 0').join('\n');
 const render=(lut?:string)=>{
 const effects=lut?{count:1,key:'lut',types:[67,...Array(15).fill(0)],params:Array.from({length:16},(_,i)=>new T.Vector4(i===0?1:0,0,0,0)),colors:Array.from({length:16},()=>new T.Vector3()),luts:[lut]}:null;
 comp.render({scene,camera,width:32,height:32,background:null,offscreen:true,items:[{type:'layer',id:'art',objects:[mesh],effects}]});
 return Array.from(comp.readPixels().data.slice((16*32+16)*4,(16*32+16)*4+4)) as number[];
 };
 const base=render(),same=render(identity),red=render(solid),restored=render(identity);
 comp.dispose();mesh.geometry.dispose();mesh.material.dispose();renderer.dispose();
 return {base,same,red,restored};
 });
 result.base.forEach((v,i)=>expect(Math.abs(v-result.same[i])).toBeLessThanOrEqual(2));
 expect(result.red[0]).toBeGreaterThanOrEqual(253);expect(result.red.slice(1,3)).toEqual([0,0]);
 expect(Math.abs(result.red[3]-result.base[3])).toBeLessThanOrEqual(1);
 expect(result.restored).toEqual(result.same);
});
