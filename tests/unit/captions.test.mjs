import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const out=await build({entryPoints:['src/captions.ts'],bundle:true,format:'esm',write:false});
const {parseCaptions,captionFrames}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
test('SRT cues preserve multiline text and composition timing',()=>{
 const cues=parseCaptions('1\r\n00:00:00,500 --> 00:00:02,000\r\nHello\r\nworld\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nNext');
 assert.deepEqual(captionFrames(cues,30,105),[{start:15,duration:45,text:'Hello\nworld'},{start:90,duration:15,text:'Next'}]);
});
test('WebVTT cues ignore markup and settings without altering text',()=>{
 assert.deepEqual(parseCaptions('WEBVTT\n\n00:01.250 --> 00:02.500 align:center\n<b>Hi</b>'),[{start:1.25,end:2.5,text:'Hi'}]);
});
test('invalid ranges are rejected, out-of-range cues are omitted',()=>{
 assert.throws(()=>parseCaptions('1\n00:01.000 --> 00:00.000\nInvalid'),/interval/);
 assert.deepEqual(captionFrames([{start:3,end:4,text:'Late'}],30,60),[]);
});
