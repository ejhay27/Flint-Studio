import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const built=await build({entryPoints:['src/effects.ts'],bundle:true,format:'esm',write:false});
const {animatedEffectParams:at,editEffectParam:edit,createEffect,effectVector,EFFECTS}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
test('effect defaults have finite scalar shader parameters',()=>{
  for(const d of EFFECTS)assert.ok(effectVector(createEffect(d.id),0).every(Number.isFinite),d.id);
});
test('amount and mirror packing use the declared keys',()=>{
  for(const type of ['film-grain','hue-shift','turbulence','mirror']){
    const e=createEffect(type);e.params[type==='mirror'?'axis':'amount']=.32;
    const def=EFFECTS.find(d=>d.id===type),param=def.params.find(p=>p.key===(type==='mirror'?'axis':'amount'));
    assert.equal(effectVector(e,0)[0],Math.min(param.max,Math.max(param.min,.32)));
  }
});
test('numeric curves hold both endpoints and interpolate inside',()=>{
 const e={...createEffect('brightness-contrast'),keys:[{frame:10,params:{brightness:0}},{frame:20,params:{brightness:1}}]};
 assert.equal(at(e,0).brightness,0);assert.equal(at(e,30).brightness,1);assert.equal(at(e,15).brightness,.5);
 assert.equal(at(e,15).contrast,1);
});
test('unsorted sparse curves animate independently without extrapolation',()=>{
 const e={...createEffect('brightness-contrast'),keys:[{frame:20,params:{brightness:1}},{frame:10,params:{brightness:0}},{frame:5,params:{contrast:2}},{frame:25,params:{contrast:0}}]};
 assert.deepEqual(at(e,15),{brightness:.5,contrast:1});
});
test('color curves interpolate rather than ignoring keyed colors',()=>{
 const e={...createEffect('chroma-key'),keys:[{frame:0,params:{keyColor:'#ff0000'}},{frame:10,params:{keyColor:'#0000ff'}}]};
 assert.equal(at(e,5).keyColor,'#800080');assert.equal(at(e,-10).keyColor,'#ff0000');
});
test('unanimated editing stays static and never mutates the input',()=>{
 const e=createEffect('glow'),copy=structuredClone(e),out=edit(e,'strength',2,15);
 assert.deepEqual(e,copy);assert.equal(out.params.strength,2);assert.equal(out.keys.length,0);
});
test('keyed edits replace a single parameter at the playhead and keep sibling tracks',()=>{
 const e={...createEffect('glow'),keys:[{frame:10,params:{strength:1,radius:.02}},{frame:30,params:{strength:2}}]};
 const out=edit(e,'strength',3,10);
 assert.equal(out.keys.length,2);assert.deepEqual(out.keys[0],{frame:10,params:{strength:3,radius:.02}});
 assert.equal(at(out,10).strength,3);assert.equal(e.keys[0].params.strength,1);
});
test('explicit diamond creates only the requested parameter key',()=>{
 const e=createEffect('glow'),out=edit(e,'strength',1.5,12,true);
 assert.deepEqual(out.keys,[{frame:12,params:{strength:1.5}}]);
 assert.equal(at(out,0).radius,e.params.radius);
});

test('duplicate parameter keys at the same frame use the last value consistently',()=>{
 const e={...createEffect('brightness-contrast'),keys:[{frame:0,params:{brightness:0}},{frame:0,params:{brightness:.5}},{frame:10,params:{brightness:1}}]};
 assert.equal(at(e,0).brightness,.5);assert.equal(at(e,5).brightness,.75);
});
test('legacy parameters are finite, defaulted and clamped before GPU upload',()=>{
 const e=createEffect('glow'),bad={...e,params:{radius:Infinity,strength:1000}};
 assert.equal(effectVector(bad,0)[0],e.params.radius);assert.equal(effectVector(bad,0)[1],3);
 assert.ok(effectVector({...e,params:{radius:NaN,strength:'bad'},keys:undefined},NaN).every(Number.isFinite));
});
