import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/renderInvalidation.ts'],bundle:true,format:'esm',write:false});
const {staticShapeRasterKey,staticCompositionRasterKey,canFusePreviewPass}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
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

const child=(id,start=0,duration=20)=>({...shape,id,start,duration,visible:true});
const precomp=(kids)=>({kind:'comp',id:'root',start:10,compLayers:kids});
const compKey=(root,frame=15,transitions=new Set(),exporting=false)=>staticCompositionRasterKey(root,frame,1920,1080,transitions,exporting);
test('static composition invalidation follows child content and timeline visibility',()=>{
 const root=precomp([child('a'),child('b',20)]);
 const key=compKey(root);assert.ok(key);
 assert.equal(compKey(root,16),key);
 assert.notEqual(compKey(root,30),key);
 assert.equal(compKey({...root,x:200,y:10,rotation:12}),key);
 assert.notEqual(compKey({...root,start:11}),key);
 assert.notEqual(compKey(precomp([{...child('a'),color:'#ff0000'},child('b',20)])),key);
});
test('nested child edits invalidate parent and dynamic dependencies bypass',()=>{
 const nested={kind:'comp',id:'nested',start:0,duration:60,visible:true,compLayers:[child('leaf',10)]};
 const root=precomp([nested]);assert.ok(compKey(root));
 assert.notEqual(compKey(root),compKey(precomp([{...nested,compLayers:[{...child('leaf',10),strokeWidth:7}]}])));
 assert.equal(compKey(root,15,new Set(['leaf'])),'');
 assert.equal(compKey(root,15,new Set(),true),'');
 for(const patch of [{kind:'text'},{kind:'video'},{beatSync:{}},{parentId:'parent'},{masks:[{enabled:true}]},{effects:[{enabled:true}]},{trackMatte:{sourceId:'a'}},{keys:[{}]},{shapeFill:{keys:[{}]}}])assert.equal(compKey(precomp([{...child('a'),...patch}])),'');
 assert.equal(compKey(precomp([child('a'),child('a')])),'');
 assert.equal(compKey(precomp(Array.from({length:129},(_,i)=>child(String(i))))),'');
});
