import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/trimPath.ts'],bundle:true,format:'esm',write:false});
const {measureTrimGeometry,trimGeometryPath,defaultTrimPath,trimAt,setTrimKey,normalizeTrimPath}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const node=(x,y)=>({point:{x,y},in:{x:0,y:0},out:{x:0,y:0},smooth:false});
const line={nodes:[node(0,0),node(100,0)],closed:false};
test('length-based trim slices cubic rather than replacing with a line',()=>{
 const g=measureTrimGeometry([line]);assert.equal(g.length,100);
 const d=trimGeometryPath(g,{start:0,end:50,offset:0});assert.match(d,/^M0 0 C/);assert.ok(d.endsWith('50 0'));
 assert.equal(trimGeometryPath(g,{start:25,end:25,offset:0}),'');
});
test('offset wraps around combined path length and never bridges contours',()=>{
 const g=measureTrimGeometry([line,{...line,nodes:[node(200,0),node(300,0)]}]);assert.equal(g.length,200);
 const d=trimGeometryPath(g,{start:0,end:50,offset:270});
 assert.equal((d.match(/M/g)||[]).length,2);assert.ok(d.startsWith('M250 0'));assert.ok(d.endsWith('50 0'));
});
test('trim keys animate start end and offset with independent easing',()=>{
 let p=defaultTrimPath();p=setTrimKey(p,0,{start:0,end:0,offset:0});p=setTrimKey(p,10,{start:20,end:100,offset:360});
 assert.deepEqual(trimAt(p,5),{start:10,end:50,offset:180});
 assert.equal(trimAt({...p,easing:'Ease in'},5).end,25);
 assert.equal(normalizeTrimPath({start:200,end:-5,offset:Infinity}).start,100);
});
