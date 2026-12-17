import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'));
process.env.BLOB_MOCK_DIR=dir;
process.env.SESSION_SECRET='isolated-test-secret';
process.env.ADMIN_PASSWORD='test-password-never-used-in-production';
const {sign,baseSource,store,render,current}=require('../api/_lib.js');
const cms=require('../api/cms.js');
const tok=sign(Date.now()+100000);
async function call(a,body,authorized=true) {
 let output;
 const req={url:'/api/cms?a='+a,method:body?'POST':'GET',body,headers:authorized?{authorization:'Bearer '+tok}:{}};
 const res={setHeader(){},end(b){output=JSON.parse(String(b))}};
 await cms(req,res);
 return [res.statusCode,output];
}
try{
 assert.equal((await call('state',null,false))[0],401);
 const [code,state]=await call('state');assert.equal(code,200);assert.equal(state.version,0);
 const html=baseSource().replace('data-s="hom"','data-s="hom" data-hidden="true" data-shots="[]"');
 const [saved,{ts}]=await call('publish',{source:html,files:{},expectedVersion:0,msg:'test'});
 assert.equal(saved,200);assert.equal((await current()).source,html);
 assert.match(render(await current()),/data-hidden="true"/);
 assert.equal((await call('publish',{source:html,files:{},expectedVersion:0}))[0],409);
 assert.equal((await call('translate',{text:'Hello',source:'en',target:'ar'},false))[0],401);
 assert.equal((await call('translate',{text:'Hello',source:'en',target:'en'}))[0],400);
 assert.equal((await call('translate',{text:'Hello',source:'en',target:'ar'}))[0],503);
 assert.equal((await call('capture',{url:'https://example.com'},false))[0],401);
 assert.equal((await call('capture',{url:'https://example.com'}))[0],503);
 process.env.BROWSERLESS_TOKEN='fake';process.env.CAPTURE_ALLOWED_HOSTS='example.com';
 assert.equal((await call('capture',{url:'http://example.com'}))[0],403);
 assert.equal((await call('capture',{url:'https://bad.example.com'}))[0],403);
 assert.equal((await call('capture',{url:'https://user:pass@example.com'}))[0],403);
 assert.equal((await call('capture',{url:'https://127.0.0.1'}))[0],403);
 const pdf={path:'docs/resume.pdf',type:'application/pdf',b64:Buffer.from('%PDF-1.4\nTest').toString('base64')};
 assert.equal((await call('upload',pdf,false))[0],401);
 assert.equal((await call('upload',{...pdf,b64:'ZmFrZQ=='}))[0],400);
 const [uploaded,file]=await call('upload',pdf);assert.equal(uploaded,200);
 await new Promise(r=>setTimeout(r,5));
 assert.equal((await call('publish',{source:html.replace('</body>','<a href="docs/resume.pdf">CV</a></body>'),files:{'docs/resume.pdf':file.url},expectedVersion:ts}))[0],200);
 assert(render(await current()).includes('href="'+file.url+'"'));
 await new Promise(r=>setTimeout(r,5));
 assert.equal((await call('restore',{ts}))[0],200);
 console.log('PASS: authorization, versioned publish, render, stale-version protection, restore, capture guards.');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
