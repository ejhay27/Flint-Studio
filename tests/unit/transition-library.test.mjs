import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/transitions.ts'],bundle:true,format:'esm',write:false});
const {TRANSITIONS}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
test('transition library appends 33 unique non-spatial shader operations without replacing legacy entries',()=>{
  assert.equal(TRANSITIONS.length,90);
  assert.equal(new Set(TRANSITIONS.map(d=>d.id)).size,90);
  assert.equal(TRANSITIONS[0].id,'crossfade');
  assert.equal(TRANSITIONS[56].id,'perspective-slide');
  const additions=TRANSITIONS.slice(57);
  assert.deepEqual(additions.map(d=>d.shader),Array.from({length:33},(_,i)=>39+i));
  assert.ok(additions.every(d=>!d.spatial&&d.name&&d.description&&d.category));
  assert.ok(TRANSITIONS.slice(0,57).every(d=>d.shader<39));
});
