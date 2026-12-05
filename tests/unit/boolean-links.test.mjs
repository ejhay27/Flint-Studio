import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({entryPoints:['src/booleanLinks.ts'],bundle:true,format:'esm',write:false});
const {refreshBooleanResults,releaseBooleanResult,validBooleanLink}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const layer=(id,p={})=>({id,kind:'shape',shapeType:'rectangle',keys:[],x:500,y:300,z:0,scale:1,rotation:0,rotationX:0,rotationY:0,visible:false,...p});
const link={operation:'union',sourceIds:['a','b'],sourceVisibility:[true,false]};
const project={width:1000,height:600,layers:[layer('a'),layer('b'),layer('out',{visible:true,booleanLink:link,vectorPath:'old'})]};
test('source edit and operation change regenerate path; unrelated edits do not',()=>{
 let count=0;const build=(sources,op)=>{count++;return op+sources[0].x};
 let p=refreshBooleanResults(project,build);assert.equal(p.layers[2].vectorPath,'union500');
 assert.equal(refreshBooleanResults(p,build),p);assert.equal(count,1);
 p=refreshBooleanResults({...p,layers:p.layers.map(l=>l.id==='a'?{...l,x:600}:l)},build);
 assert.equal(p.layers[2].vectorPath,'union600');assert.equal(count,2);
 p=refreshBooleanResults({...p,layers:p.layers.map(l=>l.id==='out'?{...l,booleanLink:{...link,operation:'subtract'}}:l)},build);
 assert.equal(p.layers[2].vectorPath,'subtract600');assert.equal(count,3);
});
test('missing or unsupported sources retain last path and produce a visible error',()=>{
 const p=refreshBooleanResults({...project,layers:project.layers.slice(1)},()=>{throw Error('unexpected')});
 assert.equal(p.layers[1].vectorPath,'old');assert.match(p.layers[1].booleanError,/missing/);
 const q=refreshBooleanResults({...project,layers:project.layers.map(l=>l.id==='a'?{...l,keys:[{frame:0}]}:l)},()=>{throw Error('unexpected')});
 assert.match(q.layers[2].booleanError,/static/);
});
test('release restores exact original visibility and removes only the result',()=>{
 const p=releaseBooleanResult(project,'out');assert.deepEqual(p.layers.map(l=>[l.id,l.visible]),[['a',true],['b',false]]);
 assert.equal(validBooleanLink({...link,sourceIds:['a','a']}),false);
});
