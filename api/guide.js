'use strict';
const {send}=require('./_lib');
const inbox=require('./_inbox');
const {launchSettings,knowledge,retrieve,generate,fallback,privateAuth,memoryGet,memorySave,gatewayToken,MODEL}=require('./_guide');
const counters=new Map();
let unavailableUntil=0;
function limited(req,owner){
  const key=(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]+':'+owner;
  const now=Date.now(),windowMs=owner==='request'?600000:owner===true?3600000:60000,x=counters.get(key)||{n:0,until:now+windowMs};if(x.until<=now){x.n=0;x.until=now+windowMs;}
  for(const [k,v] of counters)if(v.until<now)counters.delete(k);
  if(counters.size>=3000&&!counters.has(key))return true;
  x.n++;counters.set(key,x);return x.n>(owner==='request'?5:owner==='prepare'?20:owner===true?45:15);
}
function read(req,max=24000){return new Promise((resolve,reject)=>{if(req.body&&typeof req.body==='object'){try{if(JSON.stringify(req.body).length>max)return reject(Error('too big'));return resolve(req.body)}catch{return reject(Error('invalid'))}}if(typeof req.body==='string'){try{if(req.body.length>max)throw Error('too big');return resolve(JSON.parse(req.body))}catch(e){return reject(e)}}let n=0,b=[];req.on('data',x=>{n+=x.length;if(n>max){reject(Error('too big'));return;}b.push(x)});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(b).toString('utf8')))}catch(e){reject(e)}});req.on('error',reject);});}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){
    const {booking}=await launchSettings().catch(()=>({booking:''}));
    return send(res,200,{ready:!!gatewayToken(req),model:MODEL,booking});
  }
  if(req.method!=='POST')return send(res,405,{error:'Method not allowed'});
  // Same-origin browsers only; no CORS / credentials shared with other websites.
  const origin=req.headers.origin,host=req.headers.host;
  if(origin){try{if(new URL(origin).host!==host)return send(res,403,{error:'Origin not allowed'});}catch{return send(res,403,{error:'Origin not allowed'});}}
  let body;try{body=await read(req,privateAuth(req)?2850000:24000);}catch{return send(res,400,{error:'Invalid request'});}
  if(!body||typeof body!=='object')return send(res,400,{error:'Invalid request'});
  const owner=body.mode==='studio';if(owner&&!privateAuth(req))return send(res,401,{error:'Studio login required'});
  let streaming=false;
  const event=(type,data={})=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify({type,...data})+'\n');};
  try{
    if(body.action==='prepare-request'){
      if(owner)return send(res,400,{error:'Public request only'});
      if(limited(req,'prepare'))return send(res,429,{error:'Too many requests'});
      const proposal=inbox.signed(body.draft);
      return send(res,proposal?200:400,proposal||{error:'Invalid request details'});
    }
    if(body.action==='submit-request'){
      if(owner)return send(res,400,{error:'Public request only'});
      if(limited(req,'request'))return send(res,429,{error:'Request limit reached'});
      const result=await inbox.create(body);return send(res,result.error?400:200,result);
    }
    if(['inbox-summary','inbox-list','inbox-state'].includes(body.action)){
      if(!owner)return send(res,403,{error:'Studio only'});
      if(body.action==='inbox-summary')return send(res,200,await inbox.summary());
      if(body.action==='inbox-list')return send(res,200,await inbox.list());
      const ok=await inbox.setState(body.id,body.state);return send(res,ok?200:400,{ok});
    }
    if(body.action==='launch-settings'){
      if(!owner)return send(res,403,{error:'Studio only'});
      const settings=await launchSettings(body.settings);
      return send(res,settings?200:400,settings||{error:'Invalid booking URL or references'});
    }
    if(body.action==='memory'){
      if(!owner)return send(res,403,{error:'Studio only'});
      if(body.text===undefined)return send(res,200,{text:await memoryGet()});
      if(typeof body.text!=='string'||body.text.length>12000)return send(res,400,{error:'Memory too long'});
      await memorySave(body.text);return send(res,200,{saved:true});
    }
    const q=typeof body.question==='string'?body.question.trim():'';if(!q||q.length>1000)return send(res,400,{error:'Question must contain 1–1000 characters'});
    const throttled=limited(req,owner);if(owner&&throttled)return send(res,429,{error:'Please pause briefly before sending more Studio requests.'});
    if(body.action==='edit'){
      if(!owner)return send(res,403,{error:'Studio only'});
      const {propose}=require('./_editor');
      return send(res,200,await propose(q,body.context,req,body.history,body.analysis));
    }
    // Public streaming sends observable retrieval steps, never model reasoning or raw documents.
    if(body.stream===true&&!owner&&typeof res.write==='function'){
      streaming=true;res.statusCode=200;res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');res.flushHeaders?.();
      event('scan');
    }
    const docs=await knowledge(),context=retrieve(docs,q);
    if(streaming)event('matched',{total:docs.length,items:context.map(({id,project,title})=>({id,project,title}))});
    if(owner&&body.useMemory===true){
      const memory=await memoryGet();if(memory){const privateDocs=memory.split(/\n\s*\n/).map((s,i)=>({id:'private-'+i,title:'Owner notes',type:'private',text:s.slice(0,1600)}));context.push(...retrieve(privateDocs,q,3));}
    }
    const lang=body.lang==='en'?'English':'Arabic';
    let result;
    if(!owner&&(throttled||Date.now()<unavailableUntil))result=fallback(context,lang,429);
    else {
      if(streaming)event('compose');
      try{result=await generate({question:q,turns:body.history,docs:context,owner,lang,req,...(streaming?{onChunk:text=>event('delta',{text})}:{})});}
      catch(e){if(owner)throw e;if(e.status===429)unavailableUntil=Date.now()+60000;result=fallback(context,lang,e.status||503);}
    }
    if(streaming){event('done',result);return res.end();}
    return send(res,200,result);
  }catch(e){if(streaming){event('error',{status:e.status||503});return res.end();}return send(res,e.status||503,{error:e.status===429?'Free model limit reached. Try later.':'AI is temporarily unavailable. Please contact Rayan directly.'});}
};
