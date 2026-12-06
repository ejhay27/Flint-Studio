import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
test('paired crossfade produces opaque equal-color midpoint and preserves transparency',async({page})=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),sourcefile:'crossfade-audit.ts',loader:'ts',contents:`
 import * as THREE from 'three';
 import {FlintCompositor} from './src/compositor';
 (globalThis as any).auditCrossfade=()=>{
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:false}),comp=new FlintCompositor(renderer),scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z=2;const geo=new THREE.PlaneGeometry(2,2);
  const aMat=new THREE.MeshBasicMaterial({color:0xff0000,transparent:true,opacity:.5,depthWrite:false}),bMat=new THREE.MeshBasicMaterial({color:0x0000ff,transparent:true,opacity:.5,depthWrite:false});
  const a=new THREE.Mesh(geo,aMat),b=new THREE.Mesh(geo,bMat);scene.add(a,b);
  const render=()=>{if(!comp.render({scene,camera,width:32,height:32,background:null,offscreen:true,items:[{type:'layer',id:'a',objects:[a],crossfadePair:'t'},{type:'layer',id:'b',objects:[b],crossfadePair:'t'}]}))throw Error(comp.stats.shaderErrors.join(' '));const out=comp.readPixels();if(!out)throw Error('missing pixels');return Array.from(out.data.slice((16*32+16)*4,(16*32+16)*4+4))};
  try{const midpoint=render();aMat.opacity=.25;const transparent=render();aMat.opacity=1;bMat.opacity=0;const endpoint=render();return {midpoint,transparent,endpoint,pairs:comp.stats.crossfadePairs}}finally{comp.dispose();geo.dispose();aMat.dispose();bMat.dispose();renderer.dispose()}
 };
 `},bundle:true,platform:'browser',format:'iife',write:false});
 await page.route('**/crossfade-audit-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Crossfade audit</title>'}));
 await page.goto('/crossfade-audit-fixture');await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(()=>(window as any).auditCrossfade());
 expect(result.pairs).toBe(1);
 expect(result.midpoint[3]).toBeGreaterThanOrEqual(254);
 expect(Math.abs(result.midpoint[0]-result.midpoint[2])).toBeLessThanOrEqual(2);
 expect(result.midpoint[0]).toBeGreaterThan(180);
 expect(result.transparent[3]).toBeGreaterThanOrEqual(190);expect(result.transparent[3]).toBeLessThanOrEqual(193);
 expect(result.endpoint).toEqual([255,0,0,255]);
});
