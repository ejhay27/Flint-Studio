import {test,expect,type Page} from '@playwright/test';
import {TRANSITIONS} from '../../src/transitions';
import {sceneMaskGlow,encodeScene} from './scenes';

// Two fixed, asymmetric sources: no particles, videos, fonts or random fixtures.
const artwork=(incoming:boolean)=>`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g"><stop stop-color="${incoming?'#183c9b':'#c82a35'}"/><stop offset="1" stop-color="${incoming?'#e3b128':'#23bda5'}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><path d="${incoming?'M35 20h210v19H35zM60 50h27v100H60z':'M20 10H80V150H20zM120 20h30v40h-30zM170 90h100v15H170z'}" fill="${incoming?'#ff78ca':'#18ff36'}"/><circle cx="${incoming?245:220}" cy="${incoming?125:55}" r="23" fill="#fff"/><path d="${incoming?'M110 10L300 80':'M10 170L300 130'}" stroke="#101020" stroke-width="7"/></svg>`;
const image=(id:string,incoming:boolean)=>({...sceneMaskGlow.layers[0],id,name:id,kind:'image',
  src:'data:image/svg+xml;base64,'+Buffer.from(artwork(incoming)).toString('base64'),
  x:160,y:90,z:0,scale:2,rotation:0,masks:[],effects:[],keys:[]});
const layers=[image('outgoing',false),image('incoming',true)];
const scene=(type:string|null,patch:Record<string,unknown>={})=>({
  ...sceneMaskGlow,name:'Transition inventory',width:320,height:180,duration:4,layers,
  transitions:type?[{uid:'inventory-transition',from:'outgoing',to:'incoming',type,start:0,
    duration:30,direction:1,intensity:1.25,easing:'Linear',enabled:true,color:'#6835af',...patch}]:[],
});
const delta=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
const signatureDelta=(a:number[][],b:number[][])=>Math.max(...a.map((frame,i)=>delta(frame,b[i])));
const aliases=[
  ['circular-wipe','radial-wipe','iris'],
  ['cube-rotation','card-flip'],
  ['motion-blur','speed-ramp','whip-pan'],
];
// These are discovered regressions/limitations, not supported intensity controls.
const inertIntensity=new Set(('crossfade slide-left slide-right slide-up slide-down push zoom-in zoom-out rotate spin linear-wipe circular-wipe radial-wipe iris diamond cube-rotation elastic-zoom bounce-transition perspective-zoom dissolve noise-dissolve pixel-dissolve kaleidoscope cylinder-rotation page-turn carousel camera-dolly-in camera-dolly-out camera-orbit spatial-zoom parallax depth-reveal card-flip perspective-slide').split(' '));
async function capture(page:Page){
  return page.locator('canvas.spatial-live').evaluate((c:HTMLCanvasElement)=>{
    const t=document.createElement('canvas');t.width=96;t.height=54;
    const g=t.getContext('2d')!;g.drawImage(c,0,0,96,54);
    return Array.from(g.getImageData(0,0,96,54).data);
  });
}
async function render(page:Page,type:string|null,patch:Record<string,unknown>={},source?:number){
  const data=scene(type,patch);if(source!==undefined)data.layers=[layers[source]];
  await page.goto('/?project='+encodeScene(data));
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
  await page.waitForTimeout(450);
  const frames:number[][]=[];
  for(const frame of [6,13,23]){
    // Existing ruler uses four CSS pixels/frame at its default scale.
    await page.locator('.ruler').click({position:{x:frame*4,y:20}});
    await page.waitForTimeout(100);frames.push(await capture(page));
  }
  return frames;
}

test('transition inventory certifies rendered classes, aliases and responsive controls',async({page},info)=>{
  test.setTimeout(3_600_000);
  await page.setViewportSize({width:1366,height:768});
  const baseline=await render(page,null),outgoing=await render(page,null,{},0),incoming=await render(page,null,{},1);
  expect(signatureDelta(outgoing,incoming),'fixture sources differ').toBeGreaterThan(10);
  const repeat=await render(page,null);
  expect(signatureDelta(baseline,repeat),'fixture repeatability').toBeLessThan(.01);
  const outputs:{id:string;frames:number[][];signature:number[][]}[]=[],measurements:any[]=[];
  for(const def of TRANSITIONS){
    const frames=await render(page,def.id);
    const intensity=await render(page,def.id,{intensity:.35});
    const direction=await render(page,def.id,{direction:-1});
    const duration=await render(page,def.id,{duration:60});
    const row={
      id:def.id,name:def.name,shader:def.shader,spatial:!!def.spatial,
      sourceDelta:signatureDelta(frames,baseline),
      outgoingDelta:signatureDelta(frames,outgoing),incomingDelta:signatureDelta(frames,incoming),
      timeDelta:Math.max(delta(frames[0],frames[1]),delta(frames[1],frames[2])),
      controls:{intensity:signatureDelta(frames,intensity),direction:signatureDelta(frames,direction),duration:signatureDelta(frames,duration)},
      // Spatial transforms expose background, so nonblank means spatial/color
      // variation, not full-frame alpha/coverage. Alpha itself is always opaque.
      contrast:frames.map(f=>Math.max(...f.filter((_,i)=>i%4!==3))-Math.min(...f.filter((_,i)=>i%4!==3))),
    };
    measurements.push(row);outputs.push({id:def.id,frames,signature:[...frames,...intensity,...direction,...duration]});
    console.log('transition-inventory',JSON.stringify(row));
  }
  const pairs=outputs.flatMap((a,i)=>outputs.slice(0,i).map(b=>({a:a.id,b:b.id,
    delta:signatureDelta(a.frames,b.frames),controlSignatureDelta:signatureDelta(a.signature,b.signature)})));
  const groups:string[][]=[];
  for(const output of outputs){
    const match=groups.find(g=>signatureDelta(output.signature,outputs.find(o=>o.id===g[0])!.signature)<.01);
    if(match)match.push(output.id);else groups.push([output.id]);
  }
  const report={
    declared:TRANSITIONS.length,classes:groups.length,groups,frames:[6,13,23],resolution:[96,54],
    thresholds:{alias:.01,distinct:.05,responsive:.1},
    methodology:'Production Chromium/SwiftShader; identical fixed asymmetric image fixtures; real timeline seeks; max temporal RGB(A) mean absolute delta. Intensity 1.25→0.35, direction 1→-1, duration 30→60 at identical absolute frames. Duration intentionally changes normalized progress, not shader wall-clock time. Direction reverses shader role even when no spatial direction exists.',
    measurements:measurements.map(row=>({...row,representative:groups.find(g=>g.includes(row.id))![0],
      inertControls:Object.entries(row.controls).filter(([,d])=>Number(d)<.1).map(([name])=>name),
      certifiedParameter:row.controls.intensity>.1?'intensity':'duration'})),
    pairs,
  };
  await info.attach('transition-inventory-measurements',{body:JSON.stringify(report,null,2),contentType:'application/json'});
  // Discovery output is attached before assertions, so a failure never hides data.
  expect(TRANSITIONS).toHaveLength(90);
  expect(groups).toHaveLength(85);
  expect(groups.filter(g=>g.length>1)).toEqual(aliases);
  for(const row of measurements){
    expect(row.sourceDelta,row.id+' differs from untransitioned scene').toBeGreaterThan(.1);
    expect(row.outgoingDelta,row.id+' differs from outgoing source').toBeGreaterThan(.1);
    expect(row.incomingDelta,row.id+' differs from incoming source').toBeGreaterThan(.1);
    expect(row.timeDelta,row.id+' changes over time').toBeGreaterThan(.1);
    expect(row.controls.duration,row.id+' duration changes rendered progress').toBeGreaterThan(.1);
    if(inertIntensity.has(row.id))expect(row.controls.intensity,row.id+' intensity currently inert').toBeLessThan(.01);
    else expect(row.controls.intensity,row.id+' intensity responds').toBeGreaterThan(.1);
    if(['fade-black','fade-white','dip-color'].includes(row.id))expect(row.controls.direction,row.id+' direction currently inert').toBeLessThan(.01);
    else expect(row.controls.direction,row.id+' direction responds').toBeGreaterThan(.1);
    for(const contrast of row.contrast)expect(contrast,row.id+' is not a blank render').toBeGreaterThan(20);
  }
  for(const pair of pairs){
    if(aliases.some(g=>g.includes(pair.a)&&g.includes(pair.b))){
      expect(pair.controlSignatureDelta,`${pair.a}/${pair.b}: aliases at all times and control settings`).toBeLessThan(.01);
    }else expect(pair.delta,`${pair.a}/${pair.b}: distinct rendered classes`).toBeGreaterThan(.05);
  }
});
