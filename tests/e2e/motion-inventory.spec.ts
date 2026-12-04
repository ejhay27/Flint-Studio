import {test, expect, type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {TEXT_ANIMATIONS, newTextAnimation, type TextAnimation} from '../../src/typography';
import {SUPPORTED_TEXT_ANIMATIONS} from '../../src/textAnimations';
import {sceneMaskGlow, encodeScene} from './scenes';

// All names use exactly the same two asymmetric fixtures, never name-specific art.
// System DejaVu Sans is installed in the Linux Chromium test environment.
// Include the entrance threshold and the post-duration exit, not just midpoints.
const frames = [1, 5, 23, 41];
const sampleCount = frames.length * 2;
const fixtures = [
  {text:'Flint 7!\n asymmetric Qp', textFillMode:'solid'},
  {text:'Qp 29! Flint\n short row', textFillMode:'linear'},
] as const;
const delta = (a:number[], b:number[]) =>
  a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
const signatureDelta = (a:number[][], b:number[][]) =>
  Math.max(...a.map((pixels, i) => delta(pixels, b[i])));
const digest = (pixels:number[]) => createHash('sha256').update(Buffer.from(pixels)).digest('hex');
const rescueScopes:Record<string, TextAnimation['scope']> = {
  'tracking-reveal':'character',
  'tracking-loop':'character',
  'slide-out':'character',
};

function scene(fixture:number, animation?:TextAnimation) {
  return {...sceneMaskGlow, name:'Motion inventory', width:480, height:270,
    layers:[{...sceneMaskGlow.layers[0], id:'motion-inventory-text', name:'Asymmetric text',
      kind:'text', x:240, y:135, masks:[], effects:[], color:'#efd191',
      ...fixtures[fixture], fontFamily:'DejaVu Sans', fontSize:31, fontWeight:700,
      textAlign:'center', verticalAlign:'middle', lineSpacing:1.25,
      gradientStart:'#f05373', gradientMid:'#d9eb72', gradientEnd:'#27a6d6',
      gradientAngle:21, textAnimations:animation ? [animation] : [],
    }]};
}

async function readPixels(page:Page) {
  return page.locator('canvas.spatial-live').evaluate(async(c:HTMLCanvasElement) => {
    // React's render effects and the compositor get actual browser frames to settle.
    for(let i=0;i<2;i++) await new Promise(requestAnimationFrame);
    const t=document.createElement('canvas');t.width=160;t.height=90;
    const g=t.getContext('2d')!;g.drawImage(c,0,0,160,90);
    return Array.from(g.getImageData(0,0,160,90).data);
  });
}
async function render(page:Page, fixture:number, animation?:TextAnimation) {
  await page.goto('/?project='+encodeScene(scene(fixture, animation)));
  await expect(page.locator('canvas.spatial-live')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const result:number[][]=[];
  for(const frame of frames) {
    // The ruler deliberately snaps frame 1 to the clip's frame-0 boundary.
    if(frame===1) await page.getByTitle('Next frame',{exact:true}).click();
    else await page.locator('.ruler').click({position:{x:frame*4,y:20}});
    await expect(page.locator('.playhead')).toHaveAttribute('data-frame',String(frame));
    result.push(await readPixels(page));
  }
  return result;
}

test('spatial text texture retains ink on both sides of its centered origin',async({page},info)=>{
  await page.setViewportSize({width:1366,height:768});
  await page.context().route(/fonts\.(googleapis|gstatic)\.com/,route=>route.abort());
  const p=(await render(page,0))[0],xs:number[]=[],ys:number[]=[];
  for(let i=0;i<p.length;i+=4) {
    if(Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])>25) {
      xs.push((i/4)%160);ys.push(Math.floor(i/4/160));
    }
  }
  const bounds={minX:Math.min(...xs),maxX:Math.max(...xs),
    minY:Math.min(...ys),maxY:Math.max(...ys),inkPixels:xs.length};
  writeFileSync(info.outputPath('motion-inventory-centered-text-bounds.json'),JSON.stringify(bounds,null,2));
  await page.locator('canvas.spatial-live').screenshot({path:info.outputPath('motion-inventory-centered-text.png')});
  await info.attach('motion-inventory-centered-text-bounds',{
    body:JSON.stringify(bounds),contentType:'application/json'});
  await info.attach('motion-inventory-centered-text',{
    body:await page.locator('canvas.spatial-live').screenshot(),contentType:'image/png'});
  console.log('motion-inventory-centered-text-bounds',bounds);
  expect(bounds.inkPixels).toBeGreaterThan(150);
  expect(bounds.minX).toBeLessThan(70);
  expect(bounds.maxX).toBeGreaterThan(90);
  expect(bounds.minY).toBeLessThan(40);
  expect(bounds.maxY).toBeGreaterThan(45);
});

test('declared text motions: pixel inventory, responsive controls, time and alias classes',async({page},info)=>{
  // Hosted SwiftShader reached 45/55 entries at the former 20-minute deadline.
  // Keep every fixture, control, frame and assertion; bound the complete inventory.
  test.setTimeout(2_400_000);
  const pages=[page,await page.context().newPage()];
  await Promise.all(pages.map(p=>p.setViewportSize({width:1366,height:768})));
  await page.context().route(/fonts\.(googleapis|gstatic)\.com/,route=>route.abort());
  expect(new Set(TEXT_ANIMATIONS.map(a=>a.id))).toEqual(new Set(SUPPORTED_TEXT_ANIMATIONS));
  expect(TEXT_ANIMATIONS).toHaveLength(55);
  const capture=async(animation?:TextAnimation) =>
    (await Promise.all(pages.map((p,f)=>render(p,f,animation)))).flat();
  const source=await capture();
  const bases=[source.slice(0,frames.length),source.slice(frames.length)];
  for(const base of bases) {
    expect(signatureDelta(base,base.map(()=>base[0])),'static source stays stable').toBe(0);
    expect(new Set(base[0].filter((_,i)=>i%4!==3)).size,'source is not blank').toBeGreaterThan(20);
  }
  type Output={id:string; pixels:number[][]; measurements:any};
  const outputs:Output[]=[];
  for(const def of TEXT_ANIMATIONS) {
    const animation={...newTextAnimation(def.id,0),uid:'motion-inventory-fixed'};
    const parameter = def.id.includes('typewriter') ? 'stagger' :
      def.category==='Loop' ? 'frequency' : 'duration';
    const variant={...animation,[parameter]:parameter==='stagger'?5:parameter==='frequency'?1.7:180};
    let original=await capture(animation), changed=await capture(variant);
    const defaultSourceDelta=signatureDelta(original,source);
    const defaultParameterDelta=signatureDelta(original,changed);
    const defaultTimeDelta=Math.max(...[0,frames.length].flatMap(offset=>
      frames.slice(1).map((_,i)=>delta(original[offset+i],original[offset+i+1]))));
    let scope=animation.scope;
    if(rescueScopes[def.id]) {
      scope=rescueScopes[def.id];
      original=await capture({...animation,scope});
      changed=await capture({...variant,scope});
    }
    const sourceDelta=signatureDelta(original,source);
    const parameterDelta=signatureDelta(original,changed);
    const timeDelta=Math.max(...[0,frames.length].flatMap(offset=>
      frames.slice(1).map((_,i)=>delta(original[offset+i],original[offset+i+1]))));
    const pixels=[...original,...changed];
    const measurements={id:def.id,category:def.category,defaultScope:animation.scope,
      measuredScope:scope,parameter,parameterValues:[animation[parameter],variant[parameter]],
      defaultSourceDelta,defaultParameterDelta,defaultTimeDelta,sourceDelta,parameterDelta,timeDelta,
      samples:pixels.map((p,i)=>({fixture:Math.floor((i%sampleCount)/frames.length),frame:frames[i%frames.length],
        variant:i>=sampleCount,sha256:digest(p),sourceDelta:delta(p,source[i%sampleCount])}))};
    outputs.push({id:def.id,pixels,measurements});
    console.log('motion-inventory measured',def.id,sourceDelta,timeDelta,parameterDelta);
  }
  const repeated=await capture({...newTextAnimation('3d-orbit',0),uid:'motion-inventory-fixed'});
  expect(signatureDelta(repeated,outputs.at(-1)!.pixels.slice(0,sampleCount)),
    'repeated fixed-seed app output is deterministic').toBe(0);
  const pairs=outputs.flatMap((a,i)=>outputs.slice(0,i).map(b=>({
    a:a.id,b:b.id,delta:signatureDelta(a.pixels,b.pixels),
  })));
  const classes:{representative:string;members:string[]}[]=[];
  for(const output of outputs) {
    const alias=classes.find(c=>signatureDelta(output.pixels,
      outputs.find(o=>o.id===c.representative)!.pixels)<0.01);
    if(alias) alias.members.push(output.id);
    else classes.push({representative:output.id,members:[output.id]});
  }
  const classified=outputs.map(({id,measurements})=>{
    const group=classes.find(c=>c.members.includes(id))!;
    const exclusion=measurements.sourceDelta<=0.05?'inert under measured supported scope':
      measurements.timeDelta<=0.05?'no temporal pixel change':
      measurements.parameterDelta<=0.05?'named control does not change pixels':null;
    return {...measurements,classification:exclusion?'excluded':
      group.representative===id?'representative':'alias',
      representative:exclusion?null:group.representative,exclusion};
  });
  const certified=classified.filter(o=>o.classification==='representative');
  const report={baseline:'43ac2294dbfc486034152d323e33afc799b75234',
    environment:'production Chromium/SwiftShader; installed DejaVu Sans; no network fonts',
    frames,fixtures,thresholds:{responsive:0.05,alias:0.01},
    declared:55,certifiedCount:certified.length,names:classified,classes,pairs};
  const body=JSON.stringify(report,null,2);
  writeFileSync(info.outputPath('motion-inventory-measurements.json'),body);
  await info.attach('motion-inventory-measurements',{body,contentType:'application/json'});
  console.log('MOTION_INVENTORY',JSON.stringify(classified.map(o=>({
    id:o.id,status:o.classification,representative:o.representative,
    source:o.sourceDelta,time:o.timeDelta,parameter:o.parameterDelta,
  }))));
  // Membership is locked after discovery; equality checks cover every alias pair.
  expect(classified).toHaveLength(55);
  expect(Object.fromEntries(classified.filter(n=>n.classification==='alias')
    .map(n=>[n.id,n.representative]))).toEqual({
    'zoom-out':'zoom-in', 'mask-reveal':'fade-in',
    'shrink':'zoom-out-exit', 'mask-disappear':'fade-out',
    'floating':'wave', 'wiggle':'swing', 'breathing':'pulse',
  });
  expect(classified.filter(n=>n.classification==='excluded').map(n=>n.id))
    .toEqual(['character-disappear']);
  expect(certified).toHaveLength(47);
  for(const representative of certified) {
    expect(representative.sourceDelta,representative.id+' differs from source').toBeGreaterThan(.05);
    expect(representative.timeDelta,representative.id+' changes with time').toBeGreaterThan(.05);
    expect(representative.parameterDelta,representative.id+' control works').toBeGreaterThan(.05);
  }
  for(const pair of pairs) {
    const a=classified.find(n=>n.id===pair.a)!, b=classified.find(n=>n.id===pair.b)!;
    if(a.representative && a.representative===b.representative)
      expect(pair.delta,`${pair.a} equals alias ${pair.b}`).toBeLessThan(.01);
    else if(a.classification==='representative'&&b.classification==='representative')
      expect(pair.delta,`${pair.a} distinct from ${pair.b}`).toBeGreaterThan(.05);
  }
});
