import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/recoveryJournal.ts'],bundle:true,format:'esm',write:false});
const {readRecovery,writeRecovery,clearRecovery}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
function store(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const entry={id:'p',createdAt:1,modifiedAt:2,thumbnail:'preview',document:{name:'Draft',layers:[{id:'v',src:'blob:local',mediaId:'persisted'}]}};
test('checkpoint keeps persistent media references but strips session-only URLs and thumbnails',()=>{
 const s=store();assert.equal(writeRecovery(s,entry,'first'),true);
 const r=readRecovery(s);assert.equal(r.token,'first');assert.equal(r.entry.thumbnail,undefined);assert.equal(r.entry.document.layers[0].src,undefined);assert.equal(r.entry.document.layers[0].mediaId,'persisted');
});
test('older saves cannot clear a newer checkpoint',()=>{
 const s=store();writeRecovery(s,entry,'first');writeRecovery(s,{...entry,modifiedAt:3},'second');
 clearRecovery(s,'first');assert.equal(readRecovery(s).token,'second');clearRecovery(s,'second');assert.equal(readRecovery(s),undefined);
});
test('oversized checkpoints preserve previous valid draft and storage failures do not throw',()=>{
 const s=store();writeRecovery(s,entry,'old');assert.equal(writeRecovery(s,{...entry,document:{...entry.document,name:'x'.repeat(600000)}},'big'),false);assert.equal(readRecovery(s).token,'old');
 const broken={getItem(){throw Error('unavailable')},setItem(){throw Error('quota')},removeItem(){throw Error('unavailable')}};
 assert.equal(readRecovery(broken),undefined);assert.equal(writeRecovery(broken,entry,'new'),false);assert.doesNotThrow(()=>clearRecovery(broken,'new'));
});
test('malformed and invalid checkpoint data is ignored',()=>{
 const s=store();for(const raw of ['{','null','{"token":4}','{"token":"t","entry":{"id":"p","modifiedAt":1,"document":{"name":"n"}}}']){s.setItem('flint-recovery-v1',raw);assert.equal(readRecovery(s),undefined)}
});
