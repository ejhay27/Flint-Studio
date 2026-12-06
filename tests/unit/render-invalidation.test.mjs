import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/renderInvalidation.ts'],bundle:true,format:'esm',write:false});
const {staticShapeRasterKey,canFusePreviewPass}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const shape={kind:'shape',shapeType:'rectangle',color:'#ffffff',strokeWidth:2,strokeColor:'#000000'};
test('static raster identity ignores transform and opacity edits',()=>{
 const key=staticShapeRasterKey(shape);assert.ok(key);
 assert.equal(staticShapeRasterKey({...shape,x:5,y:7,rotation:30,opacity:.4,keys:[{frame:0}]}),key);
 for(const patch of [{color:'#123456'},{strokeWidth:4},{strokeColor:'#ffffff'},{shapeType:'ellipse'},{cornerRoundness:42},{vectorPath:'M 0 0 L 1 1'}])assert.notEqual(staticShapeRasterKey({...shape,...patch}),key);
});
test('animated and audio-reactive shapes bypass static caching',()=>{
 for(const patch of [{kind:'video'},{kind:'comp'},{visualizer:{}},{vectorKeys:[{}]},{shapeFill:{keys:[{}]}},{shapeModifiers:[{enabled:true,keys:[{}]}]},{trimPath:{enabled:true,keys:[{}]}},{strokeStyle:{keys:[{}]}}])assert.equal(staticShapeRasterKey({...shape,...patch}),'');
});
test('static modifier changes invalidate raster while disabled animated modifiers are safe',()=>{
 const a={...shape,shapeModifiers:[{enabled:false,keys:[{}]}]};
 assert.ok(staticShapeRasterKey(a));
 assert.notEqual(staticShapeRasterKey({...shape,shapeModifiers:[{enabled:true,amount:20,keys:[]}]}),staticShapeRasterKey({...shape,shapeModifiers:[{enabled:true,amount:30,keys:[]}]}));
});
test('pass fusion restricted to uncomplicated preview layers',()=>{
 const c={offscreen:false,effects:false,dof:false,displacement:false,pin:false,mask:false,matte:false,motion:false,blend:'normal'};
 assert.equal(canFusePreviewPass(c),true);
 for(const key of ['offscreen','effects','dof','displacement','pin','mask','matte','motion'])assert.equal(canFusePreviewPass({...c,[key]:true}),false);
 assert.equal(canFusePreviewPass({...c,blend:'multiply'}),false);
});
