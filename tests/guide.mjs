import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guide-test-'));
process.env.BLOB_MOCK_DIR=dir;
process.env.SESSION_SECRET='isolated-guide-test-secret';
process.env.AI_GATEWAY_API_KEY='mock-not-real';
const {baseSource,store,sign}=require('../api/_lib');
const g=require('../api/_guide');
const handler=require('../api/guide');
const tok=sign(Date.now()+100000);
let capture;
global.fetch=async(url,opts)=>{
  assert.equal(url,'https://ai-gateway.vercel.sh/v1/chat/completions');
  capture=JSON.parse(opts.body);
  assert.equal(capture.model,g.MODEL);
  return {ok:true,json:async()=>({choices:[{message:{content:'Prototype, not deployed [case-raqeeb]. [fabricated-reference]'}}],model:g.MODEL})};
};
async function call(body,auth=false,method='POST',extra={}){
  let payload;
  const res={setHeader(){},end(b){payload=JSON.parse(String(b))}};
  await handler({method,body,headers:{host:'example.test',...(auth?{authorization:'Bearer '+tok}:{}),...extra}},res);
  return [res.statusCode,payload];
}
try{
  const source=baseSource();
  const docs=g.corpus(source);
  assert(docs.find(d=>d.id==='case-raqeeb'&&d.text.length>300));
  assert(g.retrieve(docs,'Raqeeb MQTT industrial maintenance').find(d=>d.id==='case-raqeeb'));
  const hidden=g.corpus(source.replace('data-s="hom"','data-s="hom" data-hidden="true"'));
  assert(!hidden.some(d=>d.project==='hom'));
  assert.equal((await call(null,false,'GET'))[1].ready,true);
  assert.equal((await call({mode:'studio',question:'hello'}))[0],401);
  assert.equal((await call({action:'memory',text:'evil'}))[0],403);
  assert.equal((await call({question:'test'},false,'POST',{origin:'https://other.test'}))[0],403);
  assert.equal((await call({mode:'studio',action:'memory',text:'PRIVATE_TEST_MARKER Raqeeb industrial'},true))[0],200);
  const records=await store.list('site/private/assistant/');
  assert.equal(records.length,1);
  assert(!(await store.get(records[0].url)).includes('PRIVATE_TEST_MARKER'));
  assert.equal((await call({mode:'studio',action:'memory'},true))[1].text,'PRIVATE_TEST_MARKER Raqeeb industrial');
  const [status,result]=await call({question:'Raqeeb industrial maintenance',useMemory:true});
  assert.equal(status,200);assert.equal(result.evidence[0].id,'case-raqeeb');
  assert(!result.answer.includes('fabricated-reference'));
  assert(!JSON.stringify(capture).includes('PRIVATE_TEST_MARKER'));
  assert(JSON.stringify(capture).includes('[case-raqeeb]'));
  await call({mode:'studio',question:'Raqeeb industrial maintenance',useMemory:true},true);
  assert(JSON.stringify(capture).includes('PRIVATE_TEST_MARKER'));
  await call({mode:'studio',question:'Raqeeb industrial maintenance',useMemory:false},true);
  assert(!JSON.stringify(capture).includes('PRIVATE_TEST_MARKER'));
  global.fetch=async()=>({ok:false,status:429});
  assert.equal((await call({question:'Raqeeb'}))[0],429);
  console.log('PASS: retrieval, hidden projects, citation filtering, Studio auth, encrypted private memory, explicit opt-in, origin guard, free quota failure.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
