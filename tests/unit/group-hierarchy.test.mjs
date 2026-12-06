import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/groupHierarchy.ts'],bundle:true,format:'esm',write:false});
const {groupRows,toggleGroup}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const layer=(id,kind='shape',parentId)=>({id,kind,parentId});
const layers=[layer('g','group'),layer('a','shape','g'),layer('outside'),layer('sub','group','g'),layer('deep','shape','sub'),layer('last','shape','g')];
const ids=rows=>rows.map(r=>[r.layer.id,r.depth]);
test('nested groups display together without changing document order',()=>{
 const before=layers.map(l=>l.id);assert.deepEqual(ids(groupRows(layers,new Set())),[['g',0],['a',1],['sub',1],['deep',2],['last',1],['outside',0]]);
 assert.deepEqual(layers.map(l=>l.id),before);
});
test('collapse hides only descendants and retains nested collapse state',()=>{
 let state=toggleGroup(new Set(),'sub');state=toggleGroup(state,'g');
 assert.deepEqual(ids(groupRows(layers,state)),[['g',0],['outside',0]]);
 state=toggleGroup(state,'g');assert.deepEqual(ids(groupRows(layers,state)),[['g',0],['a',1],['sub',1],['last',1],['outside',0]]);
});
test('cycles and missing parents remain reachable',()=>{
 const bad=[layer('a','group','b'),layer('b','group','a'),layer('c','shape','missing'),layer('d','group','d')];
 assert.deepEqual(ids(groupRows(bad,new Set(['a','b','d']))),[['a',0],['b',0],['c',0],['d',0]]);
});
