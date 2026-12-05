import {test,expect,type Page} from '@playwright/test';
import {EFFECTS,createEffect} from '../../src/effects';
import {sceneMaskGlow,encodeScene} from './scenes';
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g"><stop stop-color="#af2233"/><stop offset="1" stop-color="#22bbee"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><path d="M20 10H80V150H20zM120 20h30v40h-30zM170 90h100v15H170z" fill="#00ff00"/><rect x="23" y="30" width="51" height="50" fill="#008000"/><rect x="23" y="90" width="51" height="50" fill="#004800"/><circle cx="220" cy="55" r="23" fill="#fff"/><path d="M10 170L300 130" stroke="#000" stroke-width="7"/></svg>`;
export const fxScene=(effects:any[]=[])=>({...sceneMaskGlow,name:'Effect laboratory',width:320,height:180,layers:[{...sceneMaskGlow.layers[0],id:'art',name:'Color study',kind:'image',src:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),x:160,y:90,masks:[],effects}]});
export async function pixels(page:Page,effects:any[]=[]){
  await page.goto('/?project='+encodeScene(fxScene(effects)));
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
  await page.waitForTimeout(650);
  return page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement)=>{
    const t=document.createElement('canvas');t.width=96;t.height=54;
    const g=t.getContext('2d')!;g.drawImage(c,0,0,96,54);return Array.from(g.getImageData(0,0,96,54).data);
  });
}
export const delta=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
for(const [type,key,a,b] of [['film-grain','amount',0,.6],['hue-shift','amount',0,.3],['turbulence','amount',0,.06],['mirror','axis',0,1]] as const){
  test(`${type}: its named parameter changes real rendered pixels`,async({page})=>{
    const fx=createEffect(type);fx.params[key]=a;const before=await pixels(page,[fx]);
    fx.params[key]=b;const after=await pixels(page,[fx]);expect(delta(before,after)).toBeGreaterThan(.2);
  });
}
test('effect animation holds the nearest endpoint instead of extrapolating',async({page})=>{
  const fx=createEffect('brightness-contrast');
  fx.keys=[{frame:30,params:{brightness:.1,contrast:1}},{frame:60,params:{brightness:.5,contrast:1}}];
  const animated=await pixels(page,[fx]);fx.keys=[];fx.params.brightness=.1;
  expect(delta(animated,await pixels(page,[fx]))).toBeLessThan(.1);
});
test('certified effect inventory has distinct rendered output and responsive parameters',async({page},info)=>{
  // 61 entries require 123 full production-page renders. Hosted SwiftShader
  // exhausted the former 2-minute budget during a parameter sample, without
  // a pixel assertion failure. Bound the expanded inventory at 30 minutes;
  // fixtures, per-render settle time and every pixel assertion stay unchanged.
  test.setTimeout(30*60_000);
  const base=await pixels(page),outputs:{id:string;pixels:number[];delta:number;parameterDelta:number}[]=[];
  for(const def of EFFECTS){
    const fx=createEffect(def.id);if(def.id==='brightness-contrast')fx.params.brightness=.13;
    const first=await pixels(page,[fx]);
    const param=def.params.find(p=>p.type!=='color')!;
    fx.params[param.key]=Number(fx.params[param.key])===param.max?param.min!:param.max!;
    const second=await pixels(page,[fx]),d=delta(base,first),pd=delta(first,second);
    expect(d,def.id+' differs from source').toBeGreaterThan(.1);
    expect(pd,def.id+' parameter works').toBeGreaterThan(.1);
    for(const previous of outputs)expect(delta(first,previous.pixels),`${def.id} distinct from ${previous.id}`).toBeGreaterThan(.05);
    outputs.push({id:def.id,pixels:first,delta:d,parameterDelta:pd});
  }
  await info.attach('verified-effect-count',{body:JSON.stringify({count:outputs.length,effects:outputs.map(({pixels,...rest})=>rest)},null,2),contentType:'application/json'});
});
test('stack order is sequential across sampling effects, and disabling preserves the source',async({page})=>{
  const negative=createEffect('negative'),blur=createEffect('gaussian-blur');blur.params.radius=.05;
  const blurOnly=await pixels(page,[blur]),ordered=await pixels(page,[negative,blur]);
  expect(delta(blurOnly,ordered)).toBeGreaterThan(5);
  negative.enabled=false;expect(delta(blurOnly,await pixels(page,[negative,blur]))).toBeLessThan(.1);
  const sepia=createEffect('sepia');
  negative.enabled=true;
  expect(delta(await pixels(page,[negative,sepia]),await pixels(page,[sepia,negative]))).toBeGreaterThan(1);
});
