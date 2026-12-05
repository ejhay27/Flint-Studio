import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/groupIsolation.ts'],bundle:true,format:'esm',write:false});
const {groupIsolationReason,isolatedGroups,isolationOwner}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const g={id:'g',kind:'group',groupIsolation:true},a={id:'a',kind:'shape',parentId:'g'},bLayer={id:'b',kind:'video',parentId:'g'},other={id:'other',kind:'shape'};
test('isolated group replaces a contiguous child run, opt-in only',()=>{
 const p={layers:[g,a,bLayer,other]},plan=isolatedGroups(p);
 assert.equal(plan.byChild.get('a').group,g);assert.equal(plan.byChild.get('a'),plan.byChild.get('b'));assert.deepEqual([...plan.ids],['g']);
 assert.equal(isolatedGroups({layers:[{...g,groupIsolation:false},a,bLayer]}).ids.size,0);
});
test('rejects interleaved layers and unisolated subgroups without losing layers',()=>{
 assert.match(groupIsolationReason({layers:[g,a,other,bLayer]},g),/together/);
 assert.equal(groupIsolationReason({layers:[g,{...a,effects:[{enabled:true}]},bLayer]},g),undefined);
 assert.match(groupIsolationReason({layers:[g,a,{...bLayer,kind:'group'}]},g),/inner group/);
});
test('rejects referenced mattes; allows child transitions',()=>{
 assert.match(groupIsolationReason({layers:[g,a,bLayer,{...other,trackMatte:{sourceId:'a'}}]},g),/matte/);
 assert.equal(groupIsolationReason({layers:[g,a,bLayer],transitions:[{enabled:true,from:'a',to:'b'}]},g),undefined);
});

test('nested groups and adjustment layers have independent render scopes',()=>{
 const inner={id:'inner',kind:'group',parentId:'g',groupIsolation:true};
 const nested={...bLayer,parentId:'inner'},adj={id:'adj',kind:'adjustment',parentId:'inner'};
 const project={layers:[g,a,inner,nested,adj,other]};
 const plan=isolatedGroups(project);
 assert.deepEqual([...plan.ids],['g','inner']);
 assert.equal(isolationOwner('b',undefined,plan.byChild).group.id,'g');
 assert.equal(isolationOwner('b','g',plan.byChild).group.id,'inner');
 assert.equal(isolationOwner('b','inner',plan.byChild),undefined);
 assert.equal(isolationOwner('other','inner',plan.byChild),null);
});
