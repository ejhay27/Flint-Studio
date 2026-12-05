import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
let harness:string;
test.beforeAll(async()=>{
 const code=await build({stdin:{contents:"export * as THREE from 'three';export {FlintCompositor} from './src/compositor';export {createEffect,effectVector} from './src/effects';export {GRADING_EFFECTS} from './src/colorGrading';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'GradeTest',write:false});
 harness=code.outputFiles[0].text;
});
test('grading controls alter real rendered pixels, preserve alpha and support neutral settings',async({page})=>{
 test.setTimeout(120000);
 await page.route('**/grading-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('/grading-harness');await page.addScriptTag({content:harness});
 const result=await page.evaluate(()=>{
  const {THREE:T,FlintCompositor,GRADING_EFFECTS,createEffect,effectVector}=(window as any).GradeTest;
  const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});renderer.setSize(64,32);
  const comp=new FlintCompositor(renderer),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
  const data=new Uint8Array(64*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<64;x++){
   const i=(y*64+x)*4;
   data[i]=x/63*255;data[i+1]=y/31*255;data[i+2]=((x+y)%32)/31*255;data[i+3]=x<4?0:128;
  }
  const texture=new T.DataTexture(data,64,32);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:texture,transparent:true}));scene.add(mesh);
  const render=(fx:any=null,shader=0)=>{
   const v=fx?effectVector(fx,0):[0,0,0,0];
   const effects=fx?{count:1,key:JSON.stringify(fx),types:[shader,...Array(15).fill(0)],params:Array.from({length:16},(_,i)=>new T.Vector4(...(i===0?v:[0,0,0,0]))),colors:Array.from({length:16},()=>new T.Vector3())}:null;
   comp.render({scene,camera,width:64,height:32,background:null,offscreen:true,items:[{type:'layer',id:'art',objects:[mesh],effects}]});
   return Array.from(comp.readPixels().data) as number[];
  };
  const diff=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
  const baseline=render();
  const neutrals:Record<string,Record<string,number>>={
   'grade-levels':{black:0,white:1,gamma:1,output:1},
   'grade-rgb-curve':{quarter:.25,middle:.5,threeQuarter:.75,channel:0},
   'grade-tonal-range':{shadows:0,midtones:0,highlights:0,pivot:.5},
   'grade-rgb-balance':{red:0,green:0,blue:0,range:0}
  };
  const rows=[];
  for(const def of GRADING_EFFECTS){
   const fx=createEffect(def.id),graded=render(fx,def.shader);
   const controls=def.params.map((p:any)=>{
    const copy=structuredClone(fx);copy.params[p.key]=p.max;
    return {key:p.key,delta:diff(graded,render(copy,def.shader))};
   });
   const neutral=render({...fx,params:neutrals[def.id]},def.shader);
   rows.push({id:def.id,delta:diff(baseline,graded),neutral:diff(baseline,neutral),controls,alpha:graded.every((v,i)=>i%4!==3||Math.abs(v-baseline[i])<=1)});
  }
  comp.dispose();mesh.geometry.dispose();mesh.material.dispose();texture.dispose();renderer.dispose();
  return rows;
 });
 expect(result).toHaveLength(4);
 for(const row of result){
  expect(row.delta,row.id+' default changes pixels').toBeGreaterThan(.1);
  expect(row.neutral,row.id+' neutral preserves image').toBeLessThanOrEqual(1);
  expect(row.alpha,row.id+' preserves alpha').toBe(true);
  for(const p of row.controls)expect(p.delta,row.id+'/'+p.key+' changes pixels').toBeGreaterThan(.1);
 }
});

test('Color Matte keys shadowed screens independently of Chroma Key while preserving neutral and foreground alpha',async({page})=>{
 await page.route('**/keying-harness',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('/keying-harness');await page.addScriptTag({content:harness});
 const result=await page.evaluate(()=>{
  const {THREE:T,FlintCompositor,createEffect,effectVector}=(window as any).GradeTest;
  const renderer=new T.WebGLRenderer({alpha:true});renderer.setSize(80,16);
  const comp=new FlintCompositor(renderer),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=5;
  // Bright screen, shadowed screen, blue foreground, neutral foreground,
  // transparent pixel. All colors except the last begin at half alpha.
  const swatches=[[0,255,0,128],[0,128,0,128],[35,75,210,128],[128,128,128,128],[0,255,0,0]];
  const bytes=new Uint8Array(80*16*4);
  for(let y=0;y<16;y++)for(let x=0;x<80;x++)bytes.set(swatches[Math.floor(x/16)],(y*80+x)*4);
  const tex=new T.DataTexture(bytes,80,16);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:tex,transparent:true}));scene.add(mesh);
  const render=(id:string,shader:number,params:Record<string,number|string>={},color=[0,1,0])=>{
   const fx=createEffect(id);Object.assign(fx.params,params);
   const effects={count:1,key:JSON.stringify(fx),types:[shader,...Array(15).fill(0)],params:Array.from({length:16},(_,i)=>new T.Vector4(...(i? [0,0,0,0]:effectVector(fx,0)))),colors:Array.from({length:16},()=>new T.Vector3(...color))};
   comp.render({scene,camera,width:80,height:16,background:null,offscreen:true,items:[{type:'layer',id:'art',objects:[mesh],effects}]});
   const p=comp.readPixels().data;return swatches.map((_,i)=>Array.from(p.slice((8*80+i*16+8)*4,(8*80+i*16+8)*4+4)) as number[]);
  };
  const matte=render('color-matte',66),chroma=render('chroma-key',9),strictLuma=render('color-matte',66,{luma:1});
  const neutral=render('color-matte',66,{keyColor:'#808080',tolerance:.08,softness:.05},[128/255,128/255,128/255]);
  comp.dispose();mesh.geometry.dispose();mesh.material.dispose();tex.dispose();renderer.dispose();
  return {matte,chroma,strictLuma,neutral};
 });
 expect(result.matte[0][3]).toBeLessThanOrEqual(1);
 expect(result.matte[1][3]).toBeLessThanOrEqual(5);
 expect(result.chroma[1][3]).toBeGreaterThan(100);
 expect(result.strictLuma[1][3]).toBeGreaterThan(100);
 expect(result.matte[2][3]).toBeCloseTo(128,0);
 expect(result.matte[3][3]).toBeCloseTo(128,0);
 expect(result.matte[4][3]).toBe(0);
 expect(result.neutral[3][3]).toBeLessThanOrEqual(1);
 expect(result.neutral[2][3]).toBeGreaterThan(100);
});
