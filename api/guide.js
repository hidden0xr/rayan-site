'use strict';
const {send}=require('./_lib');
const {knowledge,retrieve,generate,privateAuth,memoryGet,memorySave,MODEL}=require('./_guide');
const counters=new Map();
function limited(req,owner){
  const key=(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]+':'+owner;
  const now=Date.now(),x=counters.get(key)||{n:0,until:now+3600000};if(x.until<=now){x.n=0;x.until=now+3600000;}
  for(const [k,v] of counters)if(v.until<now)counters.delete(k);
  if(counters.size>=3000&&!counters.has(key))return true;
  x.n++;counters.set(key,x);return x.n>(owner?25:8);
}
function read(req){return new Promise((resolve,reject)=>{if(req.body&&typeof req.body==='object'){try{if(JSON.stringify(req.body).length>24000)return reject(Error('too big'));return resolve(req.body)}catch{return reject(Error('invalid'))}}if(typeof req.body==='string'){try{if(req.body.length>24000)throw Error('too big');return resolve(JSON.parse(req.body))}catch(e){return reject(e)}}let n=0,b=[];req.on('data',x=>{n+=x.length;if(n>24000){reject(Error('too big'));return;}b.push(x)});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(b).toString('utf8')))}catch(e){reject(e)}});req.on('error',reject);});}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET')return send(res,200,{ready:!!(process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN),model:MODEL});
  if(req.method!=='POST')return send(res,405,{error:'Method not allowed'});
  // Same-origin browsers only; no CORS / credentials shared with other websites.
  const origin=req.headers.origin,host=req.headers.host;
  if(origin){try{if(new URL(origin).host!==host)return send(res,403,{error:'Origin not allowed'});}catch{return send(res,403,{error:'Origin not allowed'});}}
  let body;try{body=await read(req);}catch{return send(res,400,{error:'Invalid request'});}
  if(!body||typeof body!=='object')return send(res,400,{error:'Invalid request'});
  const owner=body.mode==='studio';if(owner&&!privateAuth(req))return send(res,401,{error:'Studio login required'});
  try{
    if(body.action==='memory'){
      if(!owner)return send(res,403,{error:'Studio only'});
      if(body.text===undefined)return send(res,200,{text:await memoryGet()});
      if(typeof body.text!=='string'||body.text.length>12000)return send(res,400,{error:'Memory too long'});
      await memorySave(body.text);return send(res,200,{saved:true});
    }
    const q=typeof body.question==='string'?body.question.trim():'';if(!q||q.length>1000)return send(res,400,{error:'Question must contain 1–1000 characters'});
    if(limited(req,owner))return send(res,429,{error:'Free usage limit reached. Try again later.'});
    const docs=await knowledge(),context=retrieve(docs,q);
    if(owner&&body.useMemory===true){
      const memory=await memoryGet();if(memory){const privateDocs=memory.split(/\n\s*\n/).map((s,i)=>({id:'private-'+i,title:'Owner notes',type:'private',text:s.slice(0,1600)}));context.push(...retrieve(privateDocs,q,3));}
    }
    const result=await generate({question:q,turns:body.history,docs:context,owner,lang:body.lang==='en'?'English':'Arabic'});
    return send(res,200,result);
  }catch(e){return send(res,e.status||503,{error:e.status===429?'Free model limit reached. Try later.':'AI is temporarily unavailable. Please contact Rayan directly.'});}
};
