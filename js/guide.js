const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const english=()=>document.documentElement.lang==='en';
let dialog,history=[];
export function openGuide(){
  if(dialog?.open)return;
  if(dialog)dialog.remove();
  const en=english(),t=(ar,eng)=>en?eng:ar;
  dialog=el('dialog','rf-guide');dialog.dir=en?'ltr':'rtl';dialog.lang=en?'en':'ar';dialog.setAttribute('aria-labelledby','rf-guide-title');dialog.setAttribute('data-lenis-prevent','');
  const head=el('header','rf-guide-head'),symbol=el('div','rf-guide-mark','RF'),heading=el('div','rf-guide-heading');
  const title=el('h2','',t('ممثّل ريان الرقمي','Rayan’s digital representative'));title.id='rf-guide-title';
  heading.append(title,el('p','',t('ذكاء اصطناعي يستند إلى أعمال ريان المنشورة','AI grounded in Rayan’s published work')));
  const close=el('button','rf-guide-close','×');close.type='button';close.setAttribute('aria-label',t('إغلاق','Close'));close.onclick=()=>dialog.close();head.append(symbol,heading,close);
  const body=el('div','rf-guide-body'),chat=el('section','rf-guide-chat'),feed=el('div','rf-guide-feed');
  feed.setAttribute('role','log');feed.setAttribute('aria-live','polite');feed.append(el('p','rf-guide-intro',t('اسألني عن مشروع، أو ناقش معي احتياج شركتك. سأربط إجابتي بما نفّذه ريان بالفعل، وأوضح ما لا أعرفه.','Ask about a project or discuss what your company needs. I’ll connect the answer to Rayan’s actual work and distinguish what I don’t know.')));
  const suggestions=el('div','rf-guide-suggestions');
  const aside=el('aside','rf-guide-evidence');aside.append(el('h3','',t('أدلة من أعماله','Evidence from his work')));
  const refs=el('div','rf-guide-refs');refs.append(el('p','',t('ستظهر المشاريع والمصادر ذات الصلة بعد السؤال.','Relevant projects and sources will appear here.')));aside.append(refs);
  const wa=[...document.querySelectorAll('#contact a[href]')].find(a=>{try{const u=new URL(a.href);return u.protocol==='https:'&&u.hostname==='wa.me';}catch{return false;}});
  if(wa){const a=el('a','rf-guide-contact',t('تواصل مباشرة عبر واتساب ↗','Contact Rayan on WhatsApp ↗'));a.href=wa.href;a.target='_blank';a.rel='noopener noreferrer';aside.append(a);}
  const form=el('form','rf-guide-form'),input=el('textarea','rf-guide-input');input.rows=2;input.maxLength=1000;input.placeholder=t('اكتب سؤالك…','Ask a question…');input.setAttribute('aria-label',input.placeholder);input.required=true;
  const send=el('button','rf-guide-send',t('إرسال','Send'));send.type='submit';form.append(input,send);
  const notice=el('small','rf-guide-notice',t('هذا مساعد AI، وليس ريان شخصيًا. تحقق معه من أي التزام أو عرض. لا ترسل معلومات حساسة.','This is AI, not Rayan himself. Confirm commitments with him directly. Do not share sensitive information.'));
  chat.append(feed,suggestions,form,notice);body.append(chat,aside);dialog.append(head,body);document.body.append(dialog);
  let busy=false,controller;
  function add(role,text){const n=el('p','rf-guide-message '+role,text);n.dir='auto';feed.append(n);feed.scrollTop=feed.scrollHeight;return n;}
  async function ask(value){
    const q=value.trim();if(!q||busy)return;busy=true;send.disabled=true;suggestions.replaceChildren();input.value='';add('visitor',q);
    const status=add('assistant',t('أسترجع الأعمال ذات الصلة…','Finding relevant work…'));controller=new AbortController();
    try{
      const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,history,lang:en?'en':'ar'}),signal:controller.signal});
      const j=await r.json();if(!r.ok)throw new Error(r.status===429?t('بلغنا حد الاستخدام المجاني. جرّب لاحقًا.','The free usage limit has been reached. Try later.'):t('المساعد غير متاح الآن. تواصل مع ريان مباشرة.','The assistant is unavailable. Contact Rayan directly.'));
      const ids=new Map((j.evidence||[]).map((d,i)=>[d.id,i+1]));
      status.textContent=j.answer.replace(/\*\*/g,'').replace(/\[([a-z0-9-]+)\]/gi,(m,id)=>ids.has(id)?' ['+ids.get(id)+']':'');
      history.push({role:'user',content:q},{role:'assistant',content:j.answer});history=history.slice(-6);
      refs.replaceChildren();for(const d of j.evidence||[]){
        const card=el('div','rf-guide-source'),label=el('span','',ids.get(d.id)+'. '+d.title);card.append(label);
        if(d.project&&document.getElementById('dossier-'+d.project)){const b=el('button','',t('عرض دراسة المشروع ↗','Read the case study ↗'));b.type='button';b.onclick=()=>{dialog.close();document.getElementById('dossier-'+d.project).showModal();};card.append(b);}
        else if(d.id==='career'){const b=el('button','',t('عرض المسار ↗','View the journey ↗'));b.type='button';b.onclick=()=>{dialog.close();document.getElementById('path')?.scrollIntoView();};card.append(b);}
        refs.append(card);
      }
      if(!refs.childElementCount)refs.append(el('p','',t('لا توجد أدلة مذكورة في هذه الإجابة.','No references were cited in this answer.')));
    }catch(e){if(e.name==='AbortError')return;status.textContent=e.message;}
    finally{busy=false;send.disabled=false;feed.scrollTop=feed.scrollHeight;}
  }
  for(const q of [t('كيف يمكن لريان المساهمة في فريقنا؟','How could Rayan contribute to our team?'),t('ما أقوى دليل على قدراته التقنية؟','What demonstrates his technical capabilities?'),t('لدي مشكلة تشغيلية، كيف سيتعامل معها؟','How might he approach an operational problem?')]){const b=el('button','',q);b.type='button';b.onclick=()=>ask(q);suggestions.append(b);}
  form.onsubmit=e=>{e.preventDefault();ask(input.value);};
  dialog.addEventListener('close',()=>{controller?.abort();history=[];document.getElementById('rf-guide-launch')?.focus();},{once:true});dialog.showModal();
}
