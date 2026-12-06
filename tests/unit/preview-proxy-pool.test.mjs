import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['src/previewProxyPool.ts'],bundle:true,format:'esm',write:false});
const {allowProxyPreview,PreviewProxyPool}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const ctx={enabled:true,playing:true,quality:'Half',exporting:false,reading:false,nativeExport:false,precisionTool:false};
test('proxy playback is opt-in and excludes all export and precision paths',()=>{
 assert.equal(allowProxyPreview(ctx),true);
 assert.equal(allowProxyPreview({...ctx,quality:'Draft'}),true);
 for(const patch of [{enabled:false},{playing:false},{quality:'Full'},{exporting:true},{reading:true},{nativeExport:true},{precisionTool:true}])assert.equal(allowProxyPreview({...ctx,...patch}),false);
});
test('empty pool cleanup and invalidation are harmless',()=>{
 const pool=new PreviewProxyPool(()=>{});
 pool.invalidate('missing');pool.retain(new Set());pool.clear();
 assert.equal(pool.size,0);
});
