import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {measureFile,buildReport} from '../../scripts/apk-report.mjs';
test('APK report records exact standalone bytes, hash and debug status',async()=>{const dir=await mkdtemp(join(tmpdir(),'flint-apk-'));try{const app=join(dir,'app.apk'),instrument=join(dir,'test.apk'),output=join(dir,'report.json');await writeFile(app,'abc');await writeFile(instrument,'test');const r=await buildReport({app,test:instrument,commit:'a'.repeat(40),output});assert.equal(r.apk.bytes,3);assert.equal(r.apk.sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.equal(r.instrumentation.bytes,4);assert.equal(r.productionSigned,false);assert.deepEqual(JSON.parse(await readFile(output,'utf8')),r);await assert.rejects(buildReport({app,test:instrument,commit:'short',output}),/full commit SHA/);await writeFile(app,'');await assert.rejects(measureFile(app),/empty artifact/)}finally{await rm(dir,{recursive:true,force:true})}});
