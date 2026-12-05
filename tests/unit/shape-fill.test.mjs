import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/shapeFill.ts','src/vectorNodes.ts'],bundle:true,format:'esm',write:false,outdir:'dist'});
const load=f=>import('data:text/javascript;base64,'+Buffer.from(b.outputFiles.find(x=>x.path.endsWith(f)).text).toString('base64'));
const {defaultShapeFill,normalizeShapeFill,gradientGeometry,cornerRoundness}=await load('shapeFill.js');
const {primitiveContour}=await load('vectorNodes.js');
test('fill validation bounds stops and rejects invalid color values',()=>{const s=normalizeShapeFill({mode:'linear',stops:[{at:2,color:'url(x)'},{at:-1,color:'#abcdef'}],size:1000});assert.deepEqual(s.stops,[{at:0,color:'#abcdef'},{at:1,color:'#ffffff'}]);assert.equal(s.size,128)});
test('linear and radial geometry is local and aspect-aware',()=>{const s=defaultShapeFill();assert.deepEqual(gradientGeometry(s,360,180),{x1:-180,y1:-0,x2:180,y2:0,cx:0,cy:0,r:180});const p=gradientGeometry({...s,angle:90,centerX:50},360,180);assert.ok(Math.abs(p.y2-90)<1e-8);assert.equal(p.cx,90)});
test('rounded rectangles retain editable anchors and bounded roundness',()=>{assert.equal(cornerRoundness(999),100);assert.equal(primitiveContour('rounded rectangle',0).nodes.length,4);const c=primitiveContour('rounded rectangle',24);assert.equal(c.nodes.length,8);assert.ok(c.closed);assert.ok(Math.abs(c.nodes[0].point.x+136.8)<1e-8);assert.equal(primitiveContour('rounded rectangle',100).nodes.length,4)});
