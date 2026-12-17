/* Studio-only conversational draft editor. Public site imports none of this. */
(() => {
'use strict';
const S=window.StudioAgentSchema;
const $=(q,r)=>r.querySelector(q), all=(q,r)=>[...r.querySelectorAll(q)];
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const textOnly=value=>{const d=new DOMParser().parseFromString('<body>'+String(value||''),'text/html');return d.body.textContent;};
const esc=value=>{const span=document.createElement('span');span.textContent=value;return span.innerHTML;};
const setPair=(el,p)=>{if(!el)throw Error('الحقل غير موجود');el.textContent=p.ar;el.dataset.en=esc(p.en);};
const project=(d,id)=>all('.hud__p--proj',d).find(p=>p.dataset.s===id);
const serialize=d=>'<!doctype html>\n'+d.documentElement.outerHTML+'\n';
function fields(d,ctx){
 const list=ctx.collectOn(d),out=[];
 list.forEach((it,i)=>{
  if(!it.setEn||!['html','localized','label','alt','ph'].includes(it.kind))return;
  if(it.kind==='html'&&it.el.children.length)return; // Never destroy nested interactive links/markup.
  if(it.el.closest('script,style,template,svg'))return;
  const custom=it.el.closest('[data-studio-section]');
  const label=custom?'Custom section: '+custom.querySelector('h2')?.textContent:ctx.groupOf(it.el)[0]+' · '+it.el.tagName.toLowerCase()+' · '+it.kind;
  out.push({id:'f-'+i,label:label.slice(0,180),ar:textOnly(it.ar()).slice(0,1000),en:textOnly(it.en()).slice(0,1000)});
 });
 for(const [id,ar,en] of [['meta-title','title','meta[name="x-title-en"]'],['meta-description','meta[name="description"]','meta[name="x-description-en"]']]){
  const a=$(ar,d),b=$(en,d);if(a&&b)out.unshift({id,label:id,ar:(a.tagName==='TITLE'?a.textContent:a.content).slice(0,1000),en:b.content.slice(0,1000)});
 }
 all('#contact a[href]',d).forEach((a,i)=>{const href=a.getAttribute('href'),kind=href.startsWith('tel:')?'phone':href.startsWith('mailto:')?'email':href.startsWith('https://wa.me/')?'WhatsApp':href.startsWith('https://')?'website':'';if(kind)out.unshift({id:'link-'+i,label:'Contact link: '+kind,ar:href,en:href});});
 all('img[src]',d).forEach((img,i)=>{const src=img.getAttribute('src');if(/^img\/[\w./-]+\.(webp|png|jpe?g|avif)$/i.test(src)&&!src.includes('..'))out.push({id:'image-'+i,label:'Image: '+(img.alt||src).slice(0,155),ar:src,en:src});});
 return out;
}
function contextFor(d,ctx,scope,question,attachments=[]){
 const allFields=fields(d,ctx),q=question.toLowerCase().split(/\s+/).filter(w=>w.length>2);
 const ranked=allFields.filter(f=>!scope||f.label.startsWith(scope)||f.id.startsWith('meta-')).map((f,i)=>({f,i,score:q.reduce((n,w)=>n+((f.label+' '+f.ar+' '+f.en).toLowerCase().includes(w)?1:0),0)})).sort((a,b)=>b.score-a.score||a.i-b.i);
 const projects=all('.hud__p--proj',d).map(p=>({id:p.dataset.s,name:$('.hud__t',p)?.textContent.trim().slice(0,200)||p.dataset.s,hidden:p.dataset.hidden==='true',url:p.dataset.live||$('.hud__acts a[href]',p)?.getAttribute('href')||'',shots:(()=>{try{return JSON.parse(p.dataset.shots||JSON.stringify(CMSTools.DEFAULT_SHOTS[p.dataset.s]||[])).map(r=>r[0]);}catch{return [];}})()}));
 const c={fields:[],projects,attachments:attachments.map(({id,name,type,size})=>({id,name,type,size})),assets:ctx.assets().filter(p=>/^img\/[\w./-]+\.(?:webp|png|jpe?g|avif)$/i.test(p)&&!p.includes('..')).slice(0,80),colors:Object.fromEntries(S.colors.map(k=>[k,ctx.getTheme()[k]||ctx.baseTheme[k]]).filter(([,v])=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)))};
 for(const {f} of ranked){if(c.fields.length>=150)break;c.fields.push(f);if(JSON.stringify(c).length>17500){c.fields.pop();break;}}
 S.catalog(c);return c;
}
const fileB64=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});
async function applyPlan(d,theme,proposal,context,ctx,files=[]){
 S.validate(proposal,context);
 const draft=proposal.changes.every(x=>x.op==='theme')?d:d.cloneNode(true), nextTheme={...theme}, list=ctx.collectOn(draft),staged={};
 try{
 for(const x of proposal.changes){
  if(x.op==='contact_link'){
   const a=all('#contact a[href]',draft)[Number(x.id.slice(5))];if(!a)throw Error('Link missing');a.setAttribute('href',x.url);
   if(x.url.startsWith('tel:')){const number=x.url.slice(4);if(/^\+?[\d\s-]+$/.test(a.textContent.trim()))a.textContent=number;if(a.dataset.en&&/^\+?[\d\s-]+$/.test(a.dataset.en.trim()))a.dataset.en=number;}
  } else if(x.op==='document_link'){
   const f=files.find(f=>f.id===x.id)?.file;if(!f||await f.slice(0,5).text()!=='%PDF-')throw Error('Invalid PDF');
   const key=x.slot==='resume'?'resume':x.id,path='docs/'+key+'.pdf',parent=$('#contact .end__btns',draft);if(!parent)throw Error('Contact section missing');
   let a=all('[data-studio-doc]',draft).find(a=>a.dataset.studioDoc===key);if(!a){a=draft.createElement('a');a.className='btn btn--line';a.dataset.studioDoc=key;parent.append(a);}
   a.setAttribute('href',path);a.target='_blank';a.rel='noopener noreferrer';setPair(a,x);
   staged[path]={b64:await fileB64(f),type:'application/pdf',preview:URL.createObjectURL(f)};
  } else if(x.op==='image_attachment'){
   const f=files.find(f=>f.id===x.attachment)?.file,img=all('img[src]',draft)[Number(x.id.slice(6))];if(!f||!img)throw Error('Image missing');
   const path='img/'+x.attachment+'.webp';staged[path]=await ctx.encodeImage(f,path,1600);
   const bm=await createImageBitmap(f),scale=Math.min(1,1600/bm.width);img.width=Math.round(bm.width*scale);img.height=Math.round(bm.height*scale);bm.close();
   const old=img.getAttribute('src'),a=img.closest('a');img.setAttribute('src',path);img.alt=x.ar;img.dataset.enAlt=x.en;if(a?.getAttribute('href')===old)a.setAttribute('href',path);
  } else if(x.op==='image'){
   const img=all('img[src]',draft)[Number(x.id.slice(6))];if(!img)throw Error('Image missing');
   const size=await ctx.imageSize(x.asset);const old=img.getAttribute('src'),a=img.closest('a');img.width=size.width;img.height=size.height;img.setAttribute('src',x.asset);img.alt=x.ar;img.dataset.enAlt=x.en;if(a?.getAttribute('href')===old)a.setAttribute('href',x.asset);
  } else if(x.op==='study_add'){
   const study=draft.getElementById('dossier-'+x.id)?.querySelector('.study');if(!study)throw Error('Study missing');
   const section=draft.createElement('section'),h=draft.createElement('h4'),p=draft.createElement('p');setPair(h,x.title);setPair(p,x.body);section.append(h,p);study.append(section);
  } else if(x.op==='text'){
   if(x.id==='meta-title'||x.id==='meta-description'){
    const title=x.id==='meta-title',a=$(title?'title':'meta[name="description"]',draft),b=$(title?'meta[name="x-title-en"]':'meta[name="x-description-en"]',draft),og=$(title?'meta[property="og:title"]':'meta[property="og:description"]',draft);
    if(!a||!b)throw Error('Metadata field missing');if(title)a.textContent=x.ar;else a.content=x.ar;b.content=x.en;if(og)og.content=x.ar;continue;
   }
   const it=list[Number(x.id.slice(2))];if(!it?.setEn)throw Error('Field missing');
   if(it.kind==='html'){if(it.el.children.length)throw Error('Nested field');it.setAr(esc(x.ar));it.setEn(esc(x.en));}
   else{it.setAr(x.ar);it.setEn(x.en);}
   if(it.el.matches('.hud__t')){const p=it.el.closest('.hud__p');if(p){const t=draft.getElementById('dossier-'+p.dataset.s);if(t){setPair($('h3',t),x);t.setAttribute('aria-label',x.ar);}}}
  } else if(x.op==='theme')nextTheme[x.key]=x.value;
  else if(x.op==='section_add'){
   const sec=draft.createElement('section');sec.className='path';sec.dataset.studioSection=crypto.randomUUID();const title=draft.createElement('h2');title.className='display display--m led';title.id='section-'+sec.dataset.studioSection;const body=draft.createElement('p');body.className='manifest';setPair(title,x.title);setPair(body,x.body);sec.setAttribute('aria-labelledby',title.id);sec.append(title,body);$('#contact',draft).before(sec);
  } else if(x.op==='section_hide'){
   const it=list[Number(x.id.slice(2))],sec=it?.el.closest('[data-studio-section]');if(!sec)throw Error('Section missing');sec.hidden=x.hidden;
  } else if(x.op==='project_add'){
   const {p,d:study}=CMSTools.addProject(draft);setPair($('.hud__t',p),x.name);setPair($('.hud__copy',p),x.summary);
   const facts=all('.hud__facts dd',p);[x.role,x.stage,x.stack].forEach((v,i)=>setPair(facts[i],v));setPair($('.dossier__h h3',study),x.name);study.setAttribute('aria-label',x.name.ar);
   const paras=all('.study section p',study);[x.problem,x.solution,x.limits].forEach((v,i)=>setPair(paras[i],v));
   if(x.url){p.dataset.live=x.url;$('.hud__acts a',p).href=x.url;}
  } else {
   const p=project(draft,x.id);if(!p)throw Error('Project missing');
   if(x.op==='project_visibility')p.dataset.hidden=String(x.hidden);
   if(x.op==='project_move'){const rest=all('.hud__p--proj',draft).filter(e=>e!==p);(rest[x.position-1]||$('#hud [data-s="end"]',draft)).before(p);}
   if(x.op==='project_url'){p.dataset.live=x.url;let a=$('.hud__acts a',p);if(!a){a=draft.createElement('a');a.className='act';setPair(a,{ar:'زيارة المشروع',en:'Visit project'});a.target='_blank';a.rel='noopener noreferrer';$('.hud__acts',p).append(a);}a.href=x.url;}
   if(x.op==='project_color'){p.style.setProperty(x.key,x.value);for(const e of all('.ch__stage',draft))if(all('.stage',e).some(s=>s.dataset.proj===x.id))e.style.setProperty(x.key,x.value);}
   if(x.op==='shot_source'){let info;try{info=JSON.parse(p.dataset.shotInfo||'{}');}catch{info={};}info[x.shot]={...info[x.shot],url:x.url};p.dataset.shotInfo=JSON.stringify(info);}
  }
 }
 if(proposal.changes.some(x=>['project_add','project_move','project_visibility'].includes(x.op)))CMSTools.renumberProjects(draft);return {doc:draft,theme:nextTheme,staged};
 }catch(e){for(const f of Object.values(staged))URL.revokeObjectURL(f.preview);throw e;}
}
const descriptions={document_link:"إضافة ملف PDF",image_attachment:"استبدال صورة بملف",contact_link:'رابط التواصل',image:'استبدال الصورة',study_add:'إضافة فقرة لدراسة المشروع',text:'تعديل النص باللغتين',theme:'لون الموقع',project_visibility:'ظهور المشروع',project_move:'ترتيب المشروع',project_url:'رابط المشروع',project_color:'لون المشروع',shot_source:'مصدر لقطة الشاشة (ليس التقاطًا)',project_add:'مشروع جديد',section_add:'قسم جديد',section_hide:'ظهور القسم'};
function describe(x,c){
 const p=c.projects.find(p=>p.id===x.id),f=c.fields.find(f=>f.id===x.id);
 if(x.op==='document_link')return [c.attachments.find(a=>a.id===x.id).name,'',x.ar+'\n'+x.en+'\nPDF — public after publish'];
 if(x.op==='image_attachment')return [f.label,f.ar,c.attachments.find(a=>a.id===x.attachment).name+'\n'+x.ar+'\n'+x.en];
 if(x.op==='contact_link')return [f.label,f.ar,x.url];
 if(x.op==='image')return [f.label,f.ar,x.asset+'\n'+x.ar+'\n'+x.en];
 if(x.op==='study_add')return [p.name,'',x.title.ar+'\n'+x.title.en+'\n'+x.body.ar+'\n'+x.body.en];
 if(x.op==='text')return [f.label, f.ar+'\n'+f.en,x.ar+'\n'+x.en];
 if(x.op==='project_add')return [x.name.ar,'',Object.entries(x).filter(([k,v])=>v&&typeof v==='object').map(([k,v])=>k+': '+v.ar+'\n'+v.en).join('\n')+(x.url?'\n'+x.url:'')];
 if(x.op==='section_add')return [x.title.ar,'',x.title.ar+'\n'+x.title.en+'\n'+x.body.ar+'\n'+x.body.en];
 if(x.op==='theme')return [x.key,c.colors[x.key]||'—',x.value];
 return [p?.name||f?.label||x.id, x.op==='project_visibility'?String(p?.hidden):x.op==='project_move'?String(c.projects.indexOf(p)+1):x.op==='project_url'?p?.url||'—':'',x.value||x.url||String(x.position??x.hidden)];
}
let last=null,turns=[];
function mount(pg,ctx){
 const card=node('section','','card'),head=node('h2','محرر الموقع بالذكاء الاصطناعي');card.append(head,node('p','اطلب تعديلًا أو إضافة؛ راجع التغييرات ثم طبّقها على المسودة. لا ينشر المساعد شيئًا.','mute'));
 const lab=node('label','نطاق التعديل','f');lab.htmlFor='agent-scope';const scope=node('select');scope.id='agent-scope';scope.append(new Option('كل الموقع (الحقول الأقرب للسؤال)',''));
 const groups=[...new Set(fields(ctx.getDoc(),ctx).map(f=>f.label.split(' · ')[0]).filter(g=>!g.startsWith('meta-')))];for(const g of groups)scope.append(new Option(g,g));
 const input=node('textarea');input.id='agent-command';input.rows=4;input.maxLength=1000;input.placeholder='مثال: غيّر لون الموقع إلى الأزرق، أو أضف مشروعًا بهذه التفاصيل…';const label=node('label','وش تبغى تعدّل؟','f');label.htmlFor=input.id;
 let files=[],revision=0;
 const attach=node('input');attach.type='file';attach.id='agent-files';attach.multiple=true;attach.accept='.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.js,.ts,.css,.html,.py';
 const attachLabel=node('label','إرفاق ملفات (حتى 3، كل ملف 2.5 MB)','f');attachLabel.htmlFor=attach.id;
 const fileList=node('div'),consent=node('input');consent.type='checkbox';consent.id='agent-analyze-files';
 const consentLabel=node('label',' تحليل محتوى الملفات عبر Gemini (اختياري)');consentLabel.prepend(consent);
 const privacy=node('p','بدون التحليل، يرسل المساعد اسم الملف ونوعه وحجمه فقط. لا تنشر ملفات تحتوي بيانات خاصة؛ الملفات المنشورة عامة وقد تبقى في الإصدارات السابقة.','mute');
 const drawFiles=()=>{fileList.replaceChildren();for(const f of files){const row=node('div','','row');const remove=node('button','إزالة','btn sm');remove.type='button';remove.onclick=()=>{files=files.filter(x=>x!==f);revision++;review.replaceChildren();drawFiles();};row.append(node('span',f.name+' · '+Math.ceil(f.size/1024)+' KB'),remove);fileList.append(row);}};
 attach.onchange=()=>{const types={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};let rejected=0;for(const file of attach.files){const ext=file.name.split('.').pop().toLowerCase(),type=types[ext]||(['txt','md','csv','json','js','ts','css','html','py'].includes(ext)?'text/plain':'');if(!type||file.size<1||file.size>2500000||files.length>=3){rejected++;continue;}files.push({id:'att-'+crypto.randomUUID(),name:file.name.slice(0,120),size:file.size,type,file});}attach.value='';revision++;review.replaceChildren();drawFiles();msg.textContent=rejected?'لم تُقبل بعض الملفات بسبب النوع أو الحجم أو العدد.':'';};
 consent.onchange=()=>{revision++;review.replaceChildren();};
 const row=node('div','','row'),send=node('button','اقتراح التعديلات','btn pri'),undo=node('button','تراجع عن آخر تطبيق','btn'),preview=node('button','معاينة المسودة','btn');send.id='agent-propose';undo.id='agent-undo';preview.id='agent-preview';row.append(send,undo,preview);
 const msg=node('p','','mute');msg.id='agent-status';msg.setAttribute('role','status');const review=node('div');review.id='agent-review';card.append(lab,scope,label,input,attachLabel,attach,fileList,consentLabel,privacy,row,msg,review);pg.prepend(card);
 const stamp=()=>serialize(ctx.getDoc())+'\n'+JSON.stringify(ctx.getTheme())+'\n'+JSON.stringify(ctx.getThemeFile()||null)+'\n'+JSON.stringify(Object.entries(ctx.getAttachmentDrafts()).map(([k,v])=>[k,v.preview]));
 const updateUndo=()=>{undo.disabled=!last||last.after!==stamp();};updateUndo();
 preview.onclick=ctx.preview;
 undo.onclick=async()=>{try{await CMSTools.finish();if(!last||last.after!==stamp())throw Error('تغيرت المسودة؛ لا يمكن التراجع تلقائيًا دون الكتابة فوق تعديلات أخرى.');ctx.commit(last.before,last.theme,last.file,{},last.attachments);last=null;review.replaceChildren();msg.textContent='رجعت التغييرات الأخيرة.';updateUndo();}catch(e){msg.textContent=e.message;}};
 send.onclick=async()=>{
  const question=input.value.trim();if(!question)return;send.disabled=true;review.replaceChildren();msg.textContent='أقرأ مسودة الموقع وأجهّز التعديلات…';
  try{
   await CMSTools.finish();const before=stamp(),rev=revision,selected=files.slice(),c=contextFor(ctx.getDoc(),ctx,scope.value,question,selected);
   let analysis;if(consent.checked){if(selected.reduce((n,f)=>n+f.size,0)>2000000||selected.some(f=>f.type==="text/plain"&&f.size>30000))throw Error("الحد الإجمالي للتحليل 2 MB والملف النصي 30 KB.");analysis=await Promise.all(selected.map(async f=>({id:f.id,b64:await fileB64(f.file)})));}
   const p=await ctx.request({action:'edit',question,context:c,history:turns,...(analysis?.length?{analysis}:{})});S.validate(p,c);
   if(!card.isConnected||before!==stamp()||rev!==revision)throw Error('تغيّرت المسودة أثناء التحليل. أعد الطلب.');
   turns.push({role:'user',content:question},{role:'assistant',content:p.answer});turns=turns.slice(-4);
   review.append(node('p',p.answer));msg.textContent=p.changes.length?'راجع '+p.changes.length+' تعديلًا قبل التطبيق.':'لم تُقترح تغييرات.';
   if(!p.changes.length)return;
   for(const x of p.changes){const [title,old,next]=describe(x,c),d=node('details','','card');d.open=true;d.append(node('summary',descriptions[x.op]+' · '+title));if(old){d.append(node('small','قبل','mute'),node('pre',old,'agent-diff-old'));}d.append(node('small','بعد','mute'),node('pre',next,'agent-diff-new'));review.append(d);}
   const apply=node('button','طبّق على المسودة','btn pri'),discard=node('button','تجاهل','btn');apply.id='agent-apply';apply.type=discard.type='button';const actions=node('div','','row');actions.append(apply,discard);review.prepend(actions);
   discard.onclick=()=>{review.replaceChildren();msg.textContent='أُلغيت المقترحات.';};
   apply.onclick=async()=>{apply.disabled=true;try{await CMSTools.finish();if(before!==stamp()||rev!==revision)throw Error('تغيّرت المسودة. أعد الطلب قبل التطبيق.');
    const oldDoc=ctx.getDoc(),oldTheme={...ctx.getTheme()},oldFile=ctx.getThemeFile()||null,oldAttachments=ctx.getAttachmentDrafts(),result=await applyPlan(ctx.getDoc(),oldTheme,p,c,ctx,selected);if(before!==stamp()||rev!==revision){for(const f of Object.values(result.staged))URL.revokeObjectURL(f.preview);throw Error('تغيرت المسودة. أعد الطلب.');}ctx.commit(result.doc,result.theme,undefined,result.staged);last={before:oldDoc,theme:oldTheme,file:oldFile,attachments:oldAttachments,after:stamp()};review.replaceChildren();msg.textContent='طُبّقت التعديلات على المسودة، ولم تُنشر. راجع المعاينة أو انشرها بنفسك.';updateUndo();
   }catch(e){msg.textContent=e.message;apply.disabled=false;}};
  }catch(e){msg.textContent=e.message||'تعذر تجهيز التعديلات.';}finally{send.disabled=false;}
 };
}
window.StudioAgentEditor={mount,contextFor,applyPlan};
})();
