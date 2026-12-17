/* Shared, bounded change protocol. No model output is executed as HTML, CSS or code. */
(function(root,factory){const value=factory();if(typeof module==='object'&&module.exports)module.exports=value;else root.StudioAgentSchema=value;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const colors=['--night','--night2','--tent','--white','--ink','--ink2','--amber','--amber2','--dmute','--dline','--lline'];
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const text=(x,max=1600)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
const pair=x=>x&&text(x.ar)&&text(x.en);
const id=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x);
const url=x=>{try{const u=new URL(x);return typeof x==='string'&&x.length<=500&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}};
const shape=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const samePair=x=>shape(x,['ar','en'])&&pair(x);
function catalog(c){
 if(!shape(c,['fields','projects','assets','colors','attachments'])||!Array.isArray(c.fields)||c.fields.length>150||!Array.isArray(c.projects)||c.projects.length>10||!Array.isArray(c.assets)||c.assets.length>80||!shape(c.colors,colors))throw Error('Invalid editor context');
 const fields=new Set(),projects=new Set();
 for(const f of c.fields){if(!shape(f,['id','label','ar','en'])||!id(f.id)||fields.has(f.id)||!text(f.label,180)||typeof f.ar!=='string'||f.ar.length>1000||typeof f.en!=='string'||f.en.length>1000)throw Error('Invalid field');fields.add(f.id);}
 for(const p of c.projects){if(!shape(p,['id','name','hidden','url','shots'])||!id(p.id)||projects.has(p.id)||!text(p.name,200)||typeof p.hidden!=='boolean'||typeof p.url!=='string'||p.url.length>500||!Array.isArray(p.shots)||p.shots.length>6||p.shots.some(s=>!id(s)))throw Error('Invalid project');projects.add(p.id);}
 for(const a of c.assets)if(typeof a!=='string'||!/^img\/[\w./-]+\.(?:webp|png|jpe?g|avif)$/i.test(a)||a.includes('..')||a.length>180)throw Error('Invalid asset');
 for(const v of Object.values(c.colors))if(!hex(v))throw Error('Invalid color');
 const attachments=c.attachments===undefined?[]:c.attachments;
 if(!Array.isArray(attachments)||attachments.length>3)throw Error('Invalid attachments');
 const attachmentIds=new Set();
 for(const a of attachments){if(!shape(a,['id','name','type','size'])||!id(a.id)||attachmentIds.has(a.id)||!text(a.name,120)||!['application/pdf','image/png','image/jpeg','image/webp','text/plain'].includes(a.type)||!Number.isInteger(a.size)||a.size<1||a.size>2500000)throw Error('Invalid attachment');attachmentIds.add(a.id);}
 return {fields,projects,attachments};
}
function validate(p,c){
 const {fields,projects,attachments}=catalog(c);
 if(!shape(p,['answer','changes'])||!text(p.answer,1400)||!Array.isArray(p.changes)||p.changes.length>12)throw Error('Invalid change proposal');
 let count=c.projects.length;const seen=new Set();
 for(const x of p.changes){
  if(!x||typeof x.op!=='string')throw Error('Invalid operation');
  let key=x.op+':'+(x.id||x.key||'');let ok=false;
  switch(x.op){
   case 'text':ok=shape(x,['op','id','ar','en'])&&fields.has(x.id)&&!x.id.startsWith('link-')&&!x.id.startsWith('image-')&&pair(x);break;
   case 'contact_link':{
    const f=c.fields.find(f=>f.id===x.id),kind=f?.label.split(':')[1]?.trim();
    ok=shape(x,['op','id','url'])&&x.id?.startsWith('link-')&&typeof x.url==='string'&&x.url.length<=500&&!!f&&(kind==='phone'?/^tel:\+?[0-9]{7,15}$/.test(x.url):kind==='email'?/^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(x.url):kind==='WhatsApp'?/^https:\/\/wa\.me\/[0-9]{7,15}$/.test(x.url):url(x.url));break;}
   case 'document_link':key=x.slot==='resume'?'document_link:resume':key+':'+x.slot;ok=shape(x,['op','id','slot','ar','en'])&&attachments.some(a=>a.id===x.id&&a.type==='application/pdf')&&['resume','document'].includes(x.slot)&&pair(x);break;
   case 'image_attachment':ok=shape(x,['op','id','attachment','ar','en'])&&x.id?.startsWith('image-')&&fields.has(x.id)&&attachments.some(a=>a.id===x.attachment&&a.type.startsWith('image/'))&&pair(x);break;
   case 'image':ok=shape(x,['op','id','asset','ar','en'])&&x.id?.startsWith('image-')&&fields.has(x.id)&&c.assets.includes(x.asset)&&pair(x);break;
   case 'study_add':ok=shape(x,['op','id','title','body'])&&projects.has(x.id)&&samePair(x.title)&&samePair(x.body);break;
   case 'theme':ok=shape(x,['op','key','value'])&&colors.includes(x.key)&&hex(x.value);break;
   case 'project_visibility':ok=shape(x,['op','id','hidden'])&&projects.has(x.id)&&typeof x.hidden==='boolean';break;
   case 'project_move':ok=shape(x,['op','id','position'])&&projects.has(x.id)&&Number.isInteger(x.position)&&x.position>=1&&x.position<=count;break;
   case 'project_url':ok=shape(x,['op','id','url'])&&projects.has(x.id)&&url(x.url);break;
   case 'project_color':key+=':'+x.key;ok=shape(x,['op','id','key','value'])&&projects.has(x.id)&&['--cac','--cbg'].includes(x.key)&&hex(x.value);break;
   case 'shot_source':key+=':'+x.shot;ok=shape(x,['op','id','shot','url'])&&projects.has(x.id)&&c.projects.find(p=>p.id===x.id).shots.includes(x.shot)&&url(x.url);break;
   case 'project_add':key+=':'+count;ok=shape(x,['op','name','summary','role','stage','stack','problem','solution','limits','url'])&&count<10&&['name','summary','role','stage','stack','problem','solution','limits'].every(k=>samePair(x[k]))&&(!x.url||url(x.url));count++;break;
   case 'section_add':key+=':'+seen.size;ok=shape(x,['op','title','body'])&&samePair(x.title)&&samePair(x.body);break;
   case 'section_hide':ok=shape(x,['op','id','hidden'])&&fields.has(x.id)&&typeof x.hidden==='boolean'&&c.fields.find(f=>f.id===x.id).label.startsWith('Custom section:');break;
   default:break;
  }
  if(!ok||seen.has(key))throw Error('Invalid or duplicate operation: '+x.op);seen.add(key);
 }
 return p;
}
return {catalog,validate,colors};
});
