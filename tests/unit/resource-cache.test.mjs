import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/resourceCache.ts'],bundle:true,format:'esm',write:false});const {ResourceCache,textureBytes,boundedRasterSize}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
test('byte budget evicts least recently used entries and disposes exactly once',()=>{
 const disposed=[],c=new ResourceCache(10,3,v=>v.bytes,v=>disposed.push(v.id));
 c.set('a',{id:'a',bytes:4});c.set('b',{id:'b',bytes:4});c.get('a');c.set('c',{id:'c',bytes:4});
 assert.deepEqual(disposed,['b']);assert.equal(c.bytes,8);assert.equal(c.size,2);c.clear();assert.deepEqual(disposed,['b','a','c']);assert.equal(c.bytes,0);
});
test('render-pass eviction is deferred until all scene users are finished',()=>{
 const disposed=[],c=new ResourceCache(4,1,v=>v.bytes,v=>disposed.push(v.id));
 c.set('a',{id:'a',bytes:4},true);c.set('b',{id:'b',bytes:4},true);assert.deepEqual(disposed,[]);assert.equal(c.bytes,8);c.trim();assert.deepEqual(disposed,['a']);assert.equal(c.bytes,4);
});
test('oversized resources are disposed and never retained past trim',()=>{
 const disposed=[],c=new ResourceCache(4,3,v=>v.bytes,v=>disposed.push(v.id));c.set('huge',{id:'h',bytes:8});assert.equal(c.size,0);assert.deepEqual(disposed,['h']);
});
test('texture estimates include optional mipmaps and raster cap preserves aspect',()=>{
 assert.equal(textureBytes(1024,1024),4194304);assert.equal(textureBytes(300,300,true),480000);
 assert.deepEqual(boundedRasterSize(1536,8192,4096),{width:768,height:4096});
});
