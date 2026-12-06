import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/cubeLut';export * from './src/colorScopes';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {parseCube,analyzeScopes}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const identity='TITLE "Identity"\nLUT_3D_SIZE 2\n'+Array.from({length:8},(_,i)=>[(i&1),(i>>1)&1,(i>>2)&1].join(' ')).join('\n');
test('3D cube atlas preserves red-fastest source ordering and maps blue tiles horizontally',()=>{
 const lut=parseCube(identity);assert.equal(lut.size,2);assert.deepEqual(lut.min,[0,0,0]);
 for(let b=0;b<2;b++)for(let g=0;g<2;g++)for(let r=0;r<2;r++){const i=(g*4+b*2+r)*4;assert.deepEqual([...lut.rgba.slice(i,i+4)],[r*255,g*255,b*255,255])}
});
test('malformed cubes fail before texture allocation',()=>{
 for(const bad of ['LUT_3D_SIZE 34','LUT_1D_SIZE 2\n0 0 0','LUT_3D_SIZE 2\n0 0 0',identity+'\n1 1 1',identity.replace('LUT_3D_SIZE 2','DOMAIN_MIN 1 0 0\nLUT_3D_SIZE 2')])assert.throws(()=>parseCube(bad));
});
test('scopes count RGB extrema, luma and omit fully transparent pixels',()=>{
 const s=analyzeScopes(Uint8Array.of(255,0,0,255,0,255,0,255,0,0,255,0,128,128,128,255),2,2);
 assert.equal(s.count,3);
 assert.equal(s.histogram[0][63],1);assert.equal(s.histogram[1][63],1);assert.equal(s.histogram[2][63],0);
 assert.equal(s.wave.reduce((a,b)=>a+b,0),3);assert.equal(s.vector.reduce((a,b)=>a+b,0),3);
});
