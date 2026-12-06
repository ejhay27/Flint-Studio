import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,stat,writeFile} from 'node:fs/promises';
import {basename,resolve} from 'node:path';
export async function measureFile(path){
 const info=await stat(path);if(!info.isFile()||!info.size)throw Error('Missing or empty artifact: '+path);
 const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
 return {name:basename(path),bytes:info.size,sha256:hash.digest('hex')};
}
export async function buildReport({app,test,commit,output}){
 if(!/^[a-f0-9]{40}$/i.test(commit))throw Error('Expected a full commit SHA');
 const apk=await measureFile(app),instrumentation=await measureFile(test);
 const report={schema:1,commit,buildType:'debug',productionSigned:false,apk,instrumentation};
 await mkdir(resolve(output,'..'),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');
 return report;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){
 const [app,test,commit,output]=process.argv.slice(2);if(!app||!test||!commit||!output)throw Error('Usage: node scripts/apk-report.mjs APP TEST COMMIT OUTPUT');
 const result=await buildReport({app,test,commit,output});console.log(JSON.stringify(result,null,2));
}
