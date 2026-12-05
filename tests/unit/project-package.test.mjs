import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'flint-package-'));
const result=await build({entryPoints:['src/projectPackage.ts'],bundle:true,format:'esm',write:false,logLevel:'silent'});
const path=join(dir,'package.mjs');writeFileSync(path,result.outputFiles[0].text);
const {createProjectPackage,readProjectPackage}=await import(path);
const original={name:'Portable',width:1280,height:720,fps:30,duration:15,layers:[
  {id:'a',kind:'image',name:'Still',src:'blob:old',mediaId:'original',keys:[{frame:7,x:42}]},
  {id:'nested',kind:'comp',compLayers:[{id:'b',kind:'image',name:'Copy',src:'blob:old',mediaId:'original'}]},
  {id:'audio',kind:'audio',name:'Sound',src:'blob:sound',assetId:'old-audio',audioOffset:3},
  {id:'shape',kind:'shape',name:'Shape'},
]};
const normalize=x=>x;
test('portable package round trips exact binary media, nested references and editing metadata',async()=>{
  const still=new Blob([Uint8Array.of(0,1,255,127)],{type:'image/png'});
  const sound=new Blob([Uint8Array.of(42,8,0)],{type:'audio/wav'});
  let reads=0;
  const packed=await createProjectPackage(original,async l=>{reads++;return l.kind==='audio'?sound:still});
  assert.equal(reads,2,'duplicate sources are bundled once');
  assert.equal(original.layers[0].src,'blob:old','original document is unchanged');
  const stored=[];
  const restored=await readProjectPackage(packed,normalize,async blob=>{stored.push(blob);return 'local-'+stored.length});
  assert.equal(restored.layers[0].mediaId,restored.layers[1].compLayers[0].mediaId);
  assert.equal(restored.layers[0].src,undefined);
  assert.deepEqual(restored.layers[0].keys,original.layers[0].keys);
  assert.equal(restored.layers[2].assetId,undefined);
  assert.equal(restored.layers[2].audioOffset,3);
  assert.deepEqual(restored.layers[3],original.layers[3]);
  assert.equal(stored.length,2);
  assert.equal(stored[0].type,'image/png');
  assert.deepEqual([...new Uint8Array(await stored[0].arrayBuffer())],[0,1,255,127]);
  assert.deepEqual([...new Uint8Array(await stored[1].arrayBuffer())],[42,8,0]);
});
test('missing media prevents a misleading portable export',async()=>{
  await assert.rejects(()=>createProjectPackage(original,async()=>undefined),/missing or external media/);
});
test('truncated and invalid packages are rejected before writing media',async()=>{
  const packed=await createProjectPackage(original,async()=>new Blob(['abc']));
  let writes=0;
  const write=async()=>{writes++;return 'local'};
  await assert.rejects(()=>readProjectPackage(packed.slice(0,packed.size-1),normalize,write),/Invalid package asset/);
  await assert.rejects(()=>readProjectPackage(new Blob(['not-a-package']),normalize,write),/Invalid Flint package/);
  assert.equal(writes,0);
});
