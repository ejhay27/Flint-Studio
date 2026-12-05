import {test,expect} from '@playwright/test';
import {compileEffectStack} from '../../src/effects';
import {LIBRARY_TRANSITIONS} from '../../src/transitionLibrary';
import {encodeScene} from './scenes';
import {transitionLibraryScene,transitionLibrarySeekFrame} from './transition-library-scene';

test('new transition production shaders have exact endpoints and complementary deterministic masks',async({page},info)=>{
  test.setTimeout(120_000);
  // Compile the exact production function, isolated from scene blending so
  // readback measures the actual per-source alpha rather than opaque canvas alpha.
  const result=await page.evaluate(({code,definitions})=>{
    const canvas=document.createElement('canvas');canvas.width=48;canvas.height=32;
    const gl=canvas.getContext('webgl',{premultipliedAlpha:false,antialias:false})!;
    if(!gl)throw Error('WebGL unavailable');
    const shader=(type:number,source:string)=>{
      const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader failed');
      return s;
    };
    const program=gl.createProgram()!;
    gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 position;varying vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}'));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision highp float;uniform sampler2D map;varying vec2 vUv;'+code+'void main(){gl_FragColor=flintApply(texture2D(map,vUv),vUv);}'));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'link failed');
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const upload=(incoming:boolean)=>{
      const pixels=new Uint8Array(48*32*4);
      for(let y=0;y<32;y++)for(let x=0;x<48;x++){
        const i=(y*48+x)*4;
        pixels.set(incoming?[x*5,220-y*5,40,255]:[240-x*4,y*7,180,255],i);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,48,32,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    };
    upload(false);
    const transition=gl.getUniformLocation(program,'flintTransition');
    const frame=gl.getUniformLocation(program,'flintFrame');
    const render=(id:number,progress:number,role:number,intensity=1.25,time=0)=>{
      gl.uniform4f(transition,id,progress,role,intensity);gl.uniform1f(frame,time);
      gl.drawArrays(gl.TRIANGLES,0,6);
      const pixels=new Uint8Array(48*32*4);gl.readPixels(0,0,48,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    const difference=(a:Uint8Array,b:Uint8Array)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
    const alphaError=(pixels:Uint8Array,expected:number)=>pixels.reduce((max,v,i)=>i%4===3?Math.max(max,Math.abs(v-expected)):max,0);
    const sheet=document.createElement('canvas');sheet.width=960;sheet.height=792;
    const drawing=sheet.getContext('2d')!;
    drawing.fillStyle='#191c1f';drawing.fillRect(0,0,sheet.width,sheet.height);
    const rows=definitions.map((def,index)=>{
      upload(false);
      const startOut=render(def.shader,0,0),startIn=render(def.shader,0,1);
      const endOut=render(def.shader,1,0),endIn=render(def.shader,1,1);
      const original=render(0,0,0);
      const endpointColorError=Math.max(difference(startOut,original),difference(endIn,original));
      let complementError=0,determinismError=0,sourceError=0;
      let intensityDelta=0,directionDelta=0;
      const frames=[.2,13/30,23/30].map(progress=>{
        const out=render(def.shader,progress,0),incoming=render(def.shader,progress,1);
        for(let i=3;i<out.length;i+=4)complementError=Math.max(complementError,Math.abs(out[i]+incoming[i]-255));
        determinismError=Math.max(determinismError,difference(out,render(def.shader,progress,0,1.25,219)));
        intensityDelta=Math.max(intensityDelta,difference(out,render(def.shader,progress,0,.35)));
        directionDelta=Math.max(directionDelta,difference(out,incoming));
        upload(true);sourceError=Math.max(sourceError,difference(out,render(def.shader,progress,0)));
        upload(false);
        return out;
      });
      for(const intensity of [0,.35,1.25,2])for(const progress of [0,.2,13/30,23/30,1]){
        const out=render(def.shader,progress,0,intensity),incoming=render(def.shader,progress,1,intensity);
        for(let i=3;i<out.length;i+=4)complementError=Math.max(complementError,Math.abs(out[i]+incoming[i]-255));
      }
      const mask=render(def.shader,13/30,1);
      const tile=document.createElement('canvas');tile.width=48;tile.height=32;
      const pixels=tile.getContext('2d')!.createImageData(48,32);
      for(let y=0;y<32;y++)for(let x=0;x<48;x++){
        const alpha=mask[(y*48+x)*4+3];
        pixels.data.set([alpha,alpha,alpha,255],((31-y)*48+x)*4);
      }
      tile.getContext('2d')!.putImageData(pixels,0,0);
      const x=(index%6)*160,y=Math.floor(index/6)*132;
      drawing.imageSmoothingEnabled=false;drawing.drawImage(tile,x+8,y+8,144,96);
      drawing.fillStyle='#eceeec';drawing.font='10px sans-serif';drawing.fillText(def.id,x+8,y+119,146);
      return {id:def.id,shader:def.shader,endpointColorError,endpointError:Math.max(alphaError(startOut,255),alphaError(startIn,0),alphaError(endOut,0),alphaError(endIn,255)),
        complementError,determinismError,intensityDelta,directionDelta,sourceDelta:sourceError,
        timeDelta:Math.max(difference(frames[0],frames[1]),difference(frames[1],frames[2]))};
    });
    gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);
    return {rows,error:gl.getError(),contactSheet:sheet.toDataURL('image/png').split(',')[1]};
  },{code:compileEffectStack(),definitions:LIBRARY_TRANSITIONS});
  const {contactSheet,...measurements}=result;
  await info.attach('transition-library-mask-contracts',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
  await info.attach('transition-library-mask-contact-sheet',{body:Buffer.from(contactSheet,'base64'),contentType:'image/png'});
  expect(result.error).toBe(0);
  expect(result.rows).toHaveLength(33);
  for(const row of result.rows){
    expect(row.endpointError,row.id+' exact source endpoints').toBe(0);
    expect(row.endpointColorError,row.id+' unchanged endpoint colors').toBe(0);
    expect(row.complementError,row.id+' complementary alpha').toBeLessThanOrEqual(1);
    expect(row.determinismError,row.id+' independent of wall-clock frame').toBe(0);
    for(const key of ['intensityDelta','directionDelta','sourceDelta','timeDelta'] as const)
      expect(row[key],row.id+' '+key).toBeGreaterThan(.1);
  }
});

test('new transition applies through the browser, edits pixels, undoes and survives Save/Open',async({page},info)=>{
  test.setTimeout(180_000);
  await page.setViewportSize({width:1366,height:900});
  await page.goto('/?project='+encodeScene(transitionLibraryScene));
  const canvas=page.locator('canvas.spatial-live');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);
  const seek=async()=>{
    await page.locator('.ruler').click({position:{x:transitionLibrarySeekFrame*4,y:20}});
    await page.waitForTimeout(200);
  };
  const capture=()=>canvas.evaluate((c:HTMLCanvasElement)=>{
    const t=document.createElement('canvas');t.width=96;t.height=54;
    const g=t.getContext('2d')!;g.drawImage(c,0,0,96,54);
    return Array.from(g.getImageData(0,0,96,54).data);
  });
  const delta=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
  const save=async()=>{
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    const stream=await(await pending).createReadStream(),chunks:Buffer[]=[];
    for await(const chunk of stream)chunks.push(chunk as Buffer);
    return JSON.parse(Buffer.concat(chunks).toString());
  };
  await page.locator('.track-name').first().click();
  await page.getByRole('button',{name:'Transitions',exact:true}).click();
  await seek();
  const before=await capture();
  await info.attach('transition-ui-before',{body:await page.screenshot(),contentType:'image/png'});
  await page.locator('.transition-browser').getByRole('button',{name:'Star Aperture',exact:false}).click();
  const modal=page.locator('.transition-modal');
  await modal.getByRole('combobox',{name:'Outgoing clip',exact:true}).selectOption('outgoing');
  await modal.getByRole('combobox',{name:'Incoming clip',exact:true}).selectOption('incoming');
  await modal.getByRole('spinbutton',{name:'Duration (frames)',exact:true}).fill('30');
  await modal.getByRole('button',{name:'Apply transition',exact:true}).click();
  const inspector=page.locator('.transition-inspector');
  await expect(inspector).toBeVisible();
  await inspector.getByRole('combobox',{name:'Easing',exact:true}).selectOption('Linear');
  await seek();
  const applied=await capture();
  expect(delta(before,applied),'applying new transition changes production pixels').toBeGreaterThan(.1);
  const intensity=inspector.getByRole('slider',{name:'Intensity',exact:true});
  await intensity.focus();await intensity.press('Home');
  await page.waitForTimeout(200);
  const low=await capture();
  await intensity.press('End');
  await page.waitForTimeout(200);
  const high=await capture();
  expect(delta(low,high),'UI intensity changes production pixels').toBeGreaterThan(.1);
  await page.getByTitle('Undo',{exact:true}).click();
  await expect(intensity).toHaveValue('0');
  await page.waitForTimeout(200);
  expect(delta(low,await capture()),'undo restores pixels').toBeLessThan(.01);
  await page.getByTitle('Redo',{exact:true}).click();
  await expect(intensity).toHaveValue('2');
  await inspector.getByRole('button',{name:'Reverse direction',exact:true}).click();
  await page.waitForTimeout(200);
  const reversed=await capture();
  expect(delta(high,reversed),'UI direction changes production pixels').toBeGreaterThan(.1);
  const saved=await save();
  expect(saved.transitions).toHaveLength(1);
  expect(saved.transitions[0]).toMatchObject({type:'star-aperture',intensity:2,direction:-1,duration:30,easing:'Linear'});
  await info.attach('transition-ui-after',{body:await page.screenshot(),contentType:'image/png'});
  await info.attach('transition-ui-before.flint',{body:JSON.stringify(transitionLibraryScene),contentType:'application/json'});
  await info.attach('transition-ui-after.flint',{body:JSON.stringify(saved),contentType:'application/json'});
  await page.locator('#projectOpen').setInputFiles({
    name:'transition-library.flint',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved)),
  });
  await expect(page.locator('.library-notice')).toHaveText('Project opened');
  await seek();
  expect((await save()).transitions).toEqual(saved.transitions);
  expect(delta(reversed,await capture()),'Save/Open preserves rendered transition').toBeLessThan(.01);
  await info.attach('transition-ui-measurements',{body:JSON.stringify({
    viewport:[1366,900],frame:transitionLibrarySeekFrame,transition:saved.transitions[0],
    applyDelta:delta(before,applied),intensityDelta:delta(low,high),directionDelta:delta(high,reversed),
  },null,2),contentType:'application/json'});
});
