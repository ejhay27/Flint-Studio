import {test,expect} from '@playwright/test';
import {build} from 'esbuild';

// The production compositor is bundled from the same sources as the app.
// Run on a tiny synthetic scene so this is a GPU correctness test, not an FPS benchmark.
test('all 150 effect definitions render through WebGL and shared uniforms update between passes',async({page})=>{
 test.setTimeout(240_000);
 const bundle=await build({stdin:{resolveDir:process.cwd(),sourcefile:'fx-browser-audit.ts',loader:'ts',contents:`
 import * as THREE from 'three';
 import {FlintCompositor} from './src/compositor';
 import {EFFECTS,createEffect,effectVector,hexColor} from './src/effects';
 (globalThis as any).flintAudit=()=>{
  const W=64,H=48,canvas=document.createElement('canvas');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(W,H,false);
  const comp=new FlintCompositor(renderer),scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,5000);camera.position.z=1600;camera.updateProjectionMatrix();
  const geometry=new THREE.PlaneGeometry(1.35,1.35),pixels=new Uint8Array(32*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){const i=(y*32+x)*4;pixels[i]=x*8;pixels[i+1]=y*8;pixels[i+2]=(x+y)%8<4?245:40;pixels[i+3]=x<3||y<3||x>28||y>28?0:255;}
  const texture=new THREE.DataTexture(pixels,32,32);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.01,depthWrite:true});
  const mesh=new THREE.Mesh(geometry,material);scene.add(mesh);
  const bgGeo=new THREE.PlaneGeometry(2,2),bgMat=new THREE.MeshBasicMaterial({color:0xf0b46d}),bg=new THREE.Mesh(bgGeo,bgMat);bg.position.z=-100;scene.add(bg);
  const pack=(def:any,override?:Record<string,number|string>)=>{
   const fx=createEffect(def.id);if(override)Object.assign(fx.params,override);
   const params=Array.from({length:16},()=>new THREE.Vector4()),colors=Array.from({length:16},()=>new THREE.Vector3()),types=Array(16).fill(0);
   params[0].set(...effectVector(fx,1));types[0]=def.shader;const color=def.params.find((p:any)=>p.type==='color');if(color)colors[0].set(...hexColor(fx.params[color.key]));
   return {count:1,types,params,colors,key:'audit:'+fx.type,frame:1};
  };
  const render=(fx:any,revision:string,frame:number,backdrop=false,offscreen=true)=>{
   const items:any[]=[...(backdrop?[{type:'layer',id:'background',objects:[bg]}]:[]),{type:'layer',id:'subject',objects:[mesh],effects:fx}];
   const ok=comp.render({scene,camera,items,width:W,height:H,background:null,offscreen,scale:1,profileEffects:true,temporal:{frame,step:1,revision,session:offscreen?'export':'preview'}});
   if(!ok||comp.stats.shaderErrors.length)throw Error(comp.stats.shaderErrors.join('; ')||'render did not complete');
   const out=comp.readPixels();if(!out||out.data.length!==W*H*4)throw Error('readback unavailable');
   const gl=renderer.getContext(),err=gl.getError();if(err!==gl.NO_ERROR)throw Error('WebGL error '+err);
   return out.data;
  };
  const failures:{id:string;error:string}[]=[],unchanged:string[]=[],parity:string[]=[];
  const diff=(a:Uint8Array,b:Uint8Array)=>a.some((n,i)=>Math.abs(n-b[i])>2);
  let sharedMaterials=0;
  try{
   mesh.position.x=.15;const base=render(null,'baseline',0);
   const bgBase=render(null,'background-baseline',0,true);
   for(const d of EFFECTS){
    try{
     const wrap=d.shader===105;mesh.position.x=-.15;render(pack(d),d.id,0,wrap);
     mesh.position.x=.15;const out=render(pack(d),d.id,1,wrap);
     if(!diff(out,wrap?bgBase:base))unchanged.push(d.id);
     if(!comp.stats.fxProfile.some(p=>p.shader===d.shader&&p.passes>0))throw Error('Effect pass was not profiled');
     if(!out.some((n,i)=>i%4===3&&n>0)&&![101,111].includes(d.shader))throw Error('unexpected completely transparent output');
    }catch(e){failures.push({id:d.id,error:String(e)});comp.resetTemporal();}
   }
   // Repeated legacy passes must upload different uniforms even with one material.
   const brightness=EFFECTS.find(d=>d.id==='brightness-contrast')!;
   const dark=render(pack(brightness,{brightness:-.4}),'dark',0);
   const light=render(pack(brightness,{brightness:.4}),'light',0);
   if(!diff(dark,light))failures.push({id:'shared-uniforms',error:'different brightness uniforms produced identical pixels'});
   for(const id of ['brightness-contrast','directional-blur','watercolor-wash','lightning-arc','depth-fog','local-contrast']){
    try{const d=EFFECTS.find(e=>e.id===id)!;const a=render(pack(d),'parity:'+id,1,false,true),b=render(pack(d),'parity:'+id,1,false,false);if(diff(a,b))throw Error('Full-resolution preview/export pixels differ');parity.push(id)}catch(e){failures.push({id:'parity:'+id,error:String(e)})}
   }
   sharedMaterials=comp.effectMaterialCount;
   return {count:EFFECTS.length,failures,unchanged,sharedMaterials,parity};
  }finally{comp.dispose();geometry.dispose();material.dispose();texture.dispose();bgGeo.dispose();bgMat.dispose();renderer.dispose();}
 };
 `},bundle:true,platform:'browser',format:'iife',write:false});
 await page.route('**/fx-audit-fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Flint FX audit</title>'}));
 await page.goto('/fx-audit-fixture');
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(()=> (window as any).flintAudit());
 console.log('FX GPU audit:',JSON.stringify(result));
 expect(result.count).toBe(150);
 expect(result.failures).toEqual([]);
 expect(result.sharedMaterials).toBeLessThanOrEqual(1);
 expect(result.parity).toHaveLength(6);
 // A default may legitimately be a no-op on this particular sample (e.g. LUT without a file).
 // Report those separately rather than treating registry existence as visual validation.
});
