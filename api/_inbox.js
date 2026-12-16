'use strict';
const crypto=require('crypto');
const {store}=require('./_lib');
const PREFIX='site/private/raa-inbox/';
const secret=()=>process.env.VERCEL_ENV==='preview'?process.env.PREVIEW_SESSION_SECRET:process.env.SESSION_SECRET;
const key=purpose=>{const s=secret();if(!s)throw Error('Inbox not configured');return crypto.createHash('sha256').update('raa-inbox-v1:'+purpose+'\0'+s).digest();};
const types=new Set(['project','meeting','hiring','collaboration','other']);
const states=new Set(['new','reviewing','contacted','closed']);
const idOk=id=>typeof id==='string'&&/^\d{13}-[a-f0-9]{24}$/.test(id);
const field=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function normalizeDraft(d){if(!d||!types.has(d.kind))return null;const summary=field(d.summary,1200);if(summary.length<10)return null;return {kind:d.kind,summary,name:field(d.name,120),preferred:field(d.preferred,300)};}
function signed(draft){
 const d=normalizeDraft(draft);if(!d)return null;
 const id=Date.now()+'-'+crypto.randomBytes(12).toString('hex'),expires=Date.now()+30*60000;
 const body=Buffer.from(JSON.stringify({id,expires,draft:d})).toString('base64url');
 const sig=crypto.createHmac('sha256',key('sign')).update(body).digest('base64url');
 return {draft:d,ticket:body+'.'+sig};
}
function verify(ticket){
 if(typeof ticket!=='string'||ticket.length>5000)return null;
 const [body,sig,extra]=ticket.split('.');if(!body||!sig||extra)return null;
 const expect=crypto.createHmac('sha256',key('sign')).update(body).digest(),actual=Buffer.from(sig,'base64url');
 if(actual.length!==expect.length||!crypto.timingSafeEqual(actual,expect))return null;
 try{const d=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));if(!idOk(d.id)||d.expires<Date.now()||!normalizeDraft(d.draft))return null;return d;}catch{return null;}
}
function seal(value,id){
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key('encrypt'),iv);c.setAAD(Buffer.from(id));
 const data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return JSON.stringify({iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')});
}
function unseal(raw,id){
 const x=JSON.parse(raw),d=crypto.createDecipheriv('aes-256-gcm',key('encrypt'),Buffer.from(x.iv,'base64'));d.setAAD(Buffer.from(id));d.setAuthTag(Buffer.from(x.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(x.data,'base64')),d.final()]).toString('utf8'));
}
async function index(){
 const rows=await store.list(PREFIX),requests=new Map(),status=new Map();
 for(const r of rows){const p=r.pathname.slice(PREFIX.length),m=p.match(/^requests\/(\d{13}-[a-f0-9]{24})\.json$/);if(m){requests.set(m[1],r);continue;}
 const s=p.match(/^states\/(\d{13}-[a-f0-9]{24})\/(\d{13}-[a-f0-9]{8})-(new|reviewing|contacted|closed)\.json$/);
 if(s&&(!status.has(s[1])||status.get(s[1]).version<s[2]))status.set(s[1],{version:s[2],state:s[3]});
 }
 return [...requests].map(([id,r])=>({id,url:r.url,state:status.get(id)?.state||'new'})).sort((a,b)=>b.id.localeCompare(a.id));
}
async function create({ticket,contact,consent}){
 if(consent!==true)return {error:'Consent required'};
 const d=verify(ticket);const c=field(contact,160);if(!d||c.length<3)return {error:'Invalid or expired request'};
 const pathname=PREFIX+'requests/'+d.id+'.json';
 const existing=await store.list(pathname);
 if(existing.some(r=>r.pathname===pathname))return {id:d.id,duplicate:true};
 const value={...d.draft,contact:c,receivedAt:Date.now()};
 await store.put(pathname,seal(value,d.id),{contentType:'application/json'});
 return {id:d.id};
}
async function summary(){const rows=await index();return {newCount:rows.filter(r=>r.state==='new').length,total:rows.length,latest:rows[0]?.id||null};}
async function list(){const rows=await index();const slice=rows.slice(0,60);const items=[];for(let i=0;i<slice.length;i+=6){const batch=await Promise.all(slice.slice(i,i+6).map(async r=>{try{const v=unseal(await store.get(r.url),r.id);return {id:r.id,state:r.state,...v};}catch{return {id:r.id,state:r.state,error:'Unable to decrypt'};}}));items.push(...batch);}return {items,total:rows.length,newCount:rows.filter(r=>r.state==='new').length};}
async function setState(id,state){if(!idOk(id)||!states.has(state))return false;const rows=await store.list(PREFIX+'requests/'+id+'.json');if(!rows.some(r=>r.pathname===PREFIX+'requests/'+id+'.json'))return false;await store.put(PREFIX+'states/'+id+'/'+Date.now()+'-'+crypto.randomBytes(4).toString('hex')+'-'+state+'.json','{}',{contentType:'application/json'});return true;}
module.exports={normalizeDraft,signed,verify,create,summary,list,setState};
