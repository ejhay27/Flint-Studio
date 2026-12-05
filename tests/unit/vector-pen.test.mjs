import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/vectorPen.ts'],bundle:true,format:'esm',write:false});
const {stabilizeSample,fitPenStroke,pressureProfile,appendPrecisionAnchor}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const p=(x,y,pressure=.5)=>({x,y,pressure});
test('stabilizer filters position and pressure',()=>{assert.deepEqual(stabilizeSample(p(0,0,0),p(10,20,1),.5),p(5,10,.5))});
test('freehand fitting preserves endpoints and simplifies a straight stroke',()=>{const c=fitPenStroke(Array.from({length:100},(_,i)=>p(i,0)));assert.equal(c.nodes.length,2);assert.deepEqual(c.nodes[0].point,{x:0,y:0});assert.deepEqual(c.nodes[1].point,{x:99,y:0});assert.equal(c.closed,false);assert.equal(fitPenStroke([p(0,0),p(0,0)]),undefined)});
test('pressure profile follows cumulative distance and uses 16 bounded points',()=>{const profile=pressureProfile([p(0,0,0),p(10,0,1),p(100,0,.5)]);assert.equal(profile.points.length,16);assert.equal(profile.points[0].scale,.15);assert.ok(Math.abs(profile.points.at(-1).scale-1.075)<1e-9)});
test('precision pen appends symmetric handles',()=>{const c=appendPrecisionAnchor({nodes:[],closed:false},{x:1,y:2},{x:5,y:7});assert.deepEqual(c.nodes[0].in,{x:-5,y:-7});assert.deepEqual(c.nodes[0].out,{x:5,y:7});assert.equal(c.nodes[0].smooth,true)});
