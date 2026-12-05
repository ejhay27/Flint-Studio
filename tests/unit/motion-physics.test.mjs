import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/motionPhysics.ts','src/motionExpressions.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith(f)).text).toString('base64'));
const {springDisplacement,inertiaDisplacement,gravityDisplacement}=await load('motionPhysics.js');
const {defaultDriver,applyDrivers,normalizeExpressions}=await load('motionExpressions.js');
test('spring handles underdamped, critical and overdamped motion',()=>{for(const d of [.2,1,2]){assert.equal(springDisplacement(0,50,0,2,d),50);assert.ok(Math.abs(springDisplacement(10,50,0,2,d))<.001)}assert.ok(springDisplacement(.25,50,0,2,.15)<0)});
test('inertia is stable at zero drag and asymptotically settles',()=>{assert.equal(inertiaDisplacement(2,50,0),100);assert.ok(Math.abs(inertiaDisplacement(20,100,2)-50)<1e-8)});
test('gravity and bounded bounce preserve exact impact positions',()=>{assert.equal(gravityDisplacement(2,0,10,undefined,0),20);assert.equal(gravityDisplacement(2,0,10,20,.5),20);assert.ok(Math.abs(gravityDisplacement(3,0,10,20,.5)-15)<1e-8);assert.equal(gravityDisplacement(100,0,10,20,.5),20);assert.equal(gravityDisplacement(10,0,10,20,0),20)});
test('physics drivers are deterministic, delayed and independently normalized',()=>{const base={x:0,y:0,z:0,scale:1,rotation:0,opacity:1};const d={...defaultDriver('gravity','g'),gravity:10,delay:1};const sample=t=>applyDrivers(base,[d],t,()=>undefined);assert.equal(sample(.5).y,0);assert.equal(sample(3).y,20);sample(10);assert.equal(sample(3).y,20);assert.equal(normalizeExpressions({drivers:[{...d,gravity:-50}]}).drivers[0].gravity,0)});
