const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const english=()=>document.documentElement.lang==='en';
let dialog,history=[],transcript=[],lastEvidence=[],lastQuestion='';
function avatar(){
  const a=el('div','rf-persona');a.setAttribute('aria-hidden','true');
  const orbit=el('div','rf-persona-orbit'),head=el('div','rf-persona-head'),visor=el('div','rf-persona-visor');
  visor.append(el('i','rf-eye'),el('i','rf-eye'));head.append(visor,el('div','rf-persona-sign','ر'),el('span','rf-persona-light'));
  a.append(orbit,head,el('div','rf-persona-base'));return a;
}
export function openGuide(){
  if(dialog?.open)return;
  if(dialog)dialog.remove();
  const en=english(),t=(ar,eng)=>en?eng:ar;
  dialog=el('dialog','rf-guide');dialog.dir=en?'ltr':'rtl';dialog.lang=en?'en':'ar';dialog.dataset.state='ready';dialog.setAttribute('aria-labelledby','rf-guide-title');dialog.setAttribute('data-lenis-prevent','');
  const head=el('header','rf-guide-head'),brand=el('div','rf-guide-brand'),symbol=el('div','rf-guide-mark','ر'),heading=el('div','rf-guide-heading');
  const title=el('h2','',t('راء','RAA'));title.id='rf-guide-title';
  heading.append(title,el('p','',t('الممثّل الرقمي لريان فلفلان','Rayan Filfilan’s AI representative')));
  brand.append(symbol,heading);
  const controls=el('div','rf-guide-controls'),reset=el('button','rf-guide-reset',t('محادثة جديدة','New chat')),close=el('button','rf-guide-close','×');
  reset.type=close.type='button';close.setAttribute('aria-label',t('إغلاق','Close'));close.onclick=()=>dialog.close();controls.append(reset,close);head.append(brand,controls);
  const body=el('div','rf-guide-body'),chat=el('section','rf-guide-chat'),feed=el('div','rf-guide-feed');
  feed.setAttribute('role','log');feed.setAttribute('aria-live','polite');feed.setAttribute('aria-label',t('المحادثة','Conversation'));
  const welcome=el('div','rf-guide-welcome'),welcomeHead=el('h3','',t('وش ودّك تعرف عن ريان؟','What would you like to know about Rayan?'));
  welcome.append(welcomeHead,el('p','rf-guide-intro',t('ناقش معي احتياج شركتك، أو اسأل عن فكرة أو مشروع. سأريك ما يرتبط به من أعمال ريان، بدون ادعاءات أو وعود نيابة عنه.','Discuss a challenge your company faces, or ask about an idea or project. I’ll show the relevant work, without making promises on Rayan’s behalf.')));
  const suggestions=el('div','rf-guide-suggestions');
  const questions=[
    [t('عندي تحدٍ في شركتي','I have a challenge at my company'),t('ساعدني أفهم كيف يمكن لريان أن يساهم في حل تحدٍ في شركتي، واسألني عما تحتاج معرفته.','Help me understand how Rayan might contribute to a challenge at my company. Ask what you need to know.'),t('ناقش معي المشكلة مرورًا بالأدلة','Discuss the problem and relevant evidence')],
    [t('أبغى أشوف دليل على قدراته','Show me evidence of his skills'),t('ما أقوى دليل على قدرات ريان التقنية؟','What demonstrates Rayan’s technical capabilities?'),t('استكشف مشاريع فعلية','Explore actual projects')],
    [t('نفكر نتعاون معه','We’re considering working together'),t('كيف يمكن لريان المساهمة في فريقنا؟','How could Rayan contribute to our team?'),t('اعرف مجالات التعاون الممكنة','Explore possible collaboration')]
  ];
  const aside=el('aside','rf-guide-evidence'),portrait=el('div','rf-portrait'),persona=avatar(),state=el('div','rf-state'),stateDot=el('span','rf-state-dot'),stateText=el('span','','');
  state.setAttribute('role','status');state.append(stateDot,stateText);portrait.append(persona,state);
  const evidenceHead=el('div','rf-evidence-heading');evidenceHead.append(el('h3','',t('الأدلة','Evidence')),el('span','rf-evidence-count',''));
  const refs=el('div','rf-guide-refs');refs.id='rf-guide-refs';aside.append(portrait,evidenceHead,refs);
  const wa=[...document.querySelectorAll('#contact a[href]')].find(a=>{try{const u=new URL(a.href);return u.protocol==='https:'&&u.hostname==='wa.me';}catch{return false;}});
  if(wa){const a=el('a','rf-guide-contact',t('تواصل مع ريان عبر واتساب','Contact Rayan on WhatsApp'));a.href=wa.href;a.target='_blank';a.rel='noopener noreferrer';a.append(el('span','rf-arrow','↗'));aside.append(a);}
  const compose=el('div','rf-guide-compose'),form=el('form','rf-guide-form'),input=el('textarea','rf-guide-input');input.rows=1;input.maxLength=1000;input.placeholder=t('اكتب سؤالك لراء…','Ask RAA a question…');input.setAttribute('aria-label',t('اكتب سؤالك…','Ask a question…'));input.required=true;
  const send=el('button','rf-guide-send');send.type='submit';send.setAttribute('aria-label',t('إرسال','Send'));send.append(el('span','',t('إرسال','Send')),el('span','rf-send-icon','↑'));
  const notice=el('small','rf-guide-notice',t('راء مساعد AI وليس ريان شخصيًا. لا تشارك بيانات حساسة.','RAA is an AI assistant, not Rayan himself. Don’t share sensitive information.'));
  form.append(input,send);compose.append(form,notice);chat.append(feed,compose);body.append(chat,aside);dialog.append(head,body);document.body.append(dialog);
  let busy=false,controller,request=0;
  const setState=(mode,label)=>{dialog.dataset.state=mode;stateText.textContent=label;};
  function putWelcome(){
    feed.replaceChildren(welcome,suggestions);suggestions.replaceChildren();
    for(const [label,q,subtitle] of questions){const b=el('button','rf-question');b.type='button';const txt=el('span','rf-question-text');txt.append(el('strong','',label),el('small','',subtitle));b.append(txt,el('span','rf-question-arrow',en?'→':'←'));b.onclick=()=>ask(q);suggestions.append(b);}
  }
  function projectTitle(d){if(!d.project)return d.title;return document.querySelector('.hud__p[data-s="'+CSS.escape(d.project)+'"] .hud__t')?.textContent.trim()||d.title;}
  function evidence(items,initial=false){
    refs.replaceChildren();evidenceHead.firstChild.textContent=initial?t('من أعمال ريان','Explore Rayan’s work'):t('الأدلة','Evidence');evidenceHead.lastChild.textContent=initial?'':items.length?String(items.length):'';
    if(initial){const order=(window.PROJECT_ORDER||[]).filter(k=>document.getElementById('dossier-'+k));items=[...new Set([order[0],order.at(-1)])].filter(Boolean).map(project=>({project,title:window.PROJECTS?.[project]?.en||project}));}
    if(!items.length){refs.append(el('p','rf-guide-empty',initial?t('ستظهر هنا الأعمال المرتبطة بسؤالك.','Relevant work will appear here.'):t('لم تُذكر مراجع لهذه الإجابة.','No references were cited in this answer.')));return;}
    items.forEach((d,i)=>{
      const card=el('article','rf-guide-source');card.id='rf-reference-'+(i+1);card.tabIndex=-1;
      const dossier=d.project&&document.getElementById('dossier-'+d.project);
      const image=dossier?.querySelector('.cs__shot--hero img');
      if(image?.src){const img=el('img','rf-evidence-image');img.src=image.src;img.alt=image.alt||'';img.loading='lazy';img.decoding='async';img.onerror=()=>img.remove();card.append(img);}
      const info=el('div','rf-source-info');if(!initial)info.append(el('span','rf-source-number',String(i+1)));info.append(el('strong','',projectTitle(d)));card.append(info);
      if(dossier){const b=el('button','rf-source-link',t('عرض دراسة المشروع','Read the case study'));b.type='button';b.append(el('span','','↗'));b.onclick=()=>{dialog.close();dossier.showModal();};card.append(b);}
      else if(d.id==='career'||d.id==='profile'){const b=el('button','rf-source-link',t('عرض المسار','View the journey'));b.type='button';b.onclick=()=>{dialog.close();document.getElementById('path')?.scrollIntoView();};card.append(b);}
      refs.append(card);
    });
  }
  function message(role,text,items=[]){
    const box=el('article','rf-guide-message '+role),meta=el('div','rf-msg-meta');
    meta.append(el('span','rf-msg-symbol',role==='assistant'?'ر':t('أنت','You')),el('span','',role==='assistant'?t('راء','RAA'):t('سؤالك','Your question')));
    const content=el('div','rf-msg-content');content.dir='auto';
    box.append(meta,content);feed.append(box);
    renderText(content,text,items);return {box,content};
  }
  function renderText(node,text,items){
    node.replaceChildren();const ids=new Map(items.map((d,i)=>[d.id,i+1]));
    const clean=String(text).replace(/\*\*/g,'');
    for(const part of clean.split(/(\[[a-z0-9-]+\])/gi)){
      const id=part.slice(1,-1),n=ids.get(id);
      if(n){const b=el('button','rf-citation',String(n));b.type='button';b.setAttribute('aria-label',t('عرض الدليل ','View evidence ')+n);b.onclick=()=>{evidence(items);lastEvidence=items;const card=document.getElementById('rf-reference-'+n);card?.scrollIntoView({block:'nearest',behavior:'auto'});card?.focus({preventScroll:true});};node.append(b);}
      else if(!/^\[[a-z0-9-]+\]$/i.test(part))node.append(document.createTextNode(part));
    }
  }
  function scrollFeed(){feed.scrollTop=feed.scrollHeight;}
  function addCopy(box,text){const b=el('button','rf-copy',t('نسخ الرد','Copy answer'));b.type='button';b.onclick=async()=>{try{await navigator.clipboard.writeText(text.replace(/\[[a-z0-9-]+\]/gi,''));b.textContent=t('تم النسخ','Copied');}catch{b.textContent=t('حدد النص لنسخه','Select text to copy');}};box.append(b);}
  function start(){history=[];transcript=[];lastEvidence=[];lastQuestion='';putWelcome();evidence([],true);setState('ready',t('جاهز للمحادثة','Ready to chat'));}
  reset.onclick=()=>{request++;controller?.abort();busy=false;send.disabled=false;start();input.focus();};
  if(transcript.length){for(const m of transcript){const a=message(m.role,m.text,m.items);if(m.role==='assistant')addCopy(a.box,m.text);}evidence(lastEvidence);setState('ready',t('جاهز للمحادثة','Ready to chat'));scrollFeed();}
  else start();
  input.addEventListener('focus',()=>{if(!busy)setState('listening',t('أسمعك','Listening'));});
  input.addEventListener('blur',()=>{if(!busy&&dialog.dataset.state==='listening')setState('ready',t('جاهز للمحادثة','Ready to chat'));});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}});
  form.onsubmit=e=>{e.preventDefault();ask(input.value);};
  async function ask(value){
    const q=value.trim();if(!q||busy)return;busy=true;send.disabled=true;const seq=++request;lastQuestion=q;
    welcome.remove();suggestions.remove();input.value='';message('visitor',q);transcript.push({role:'visitor',text:q});
    const status=message('assistant',t('أبحث في أعمال ريان…','Looking through Rayan’s work…'));status.box.classList.add('rf-pending');
    setState('thinking',t('أسترجع الأدلة وأحلّل سؤالك','Retrieving evidence and reasoning'));scrollFeed();controller=new AbortController();
    try{
      const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,history,lang:en?'en':'ar'}),signal:controller.signal});
      const j=await r.json();if(seq!==request)return;
      if(!r.ok)throw new Error(r.status===429?t('وصلنا للحد المجاني الآن. جرّب لاحقًا أو تواصل مع ريان مباشرة.','The free usage limit has been reached. Try later or contact Rayan directly.'):t('المساعد غير متاح الآن. تقدر تتواصل مع ريان مباشرة.','The assistant is unavailable. You can contact Rayan directly.'));
      const items=Array.isArray(j.evidence)?j.evidence:[];
      status.box.classList.remove('rf-pending');renderText(status.content,j.answer,items);addCopy(status.box,j.answer);
      history.push({role:'user',content:q},{role:'assistant',content:j.answer});history=history.slice(-6);
      transcript.push({role:'assistant',text:j.answer,items});lastEvidence=items;evidence(items);
      setState('answered',t('تمت الإجابة','Answered'));
    }catch(e){
      if(e.name==='AbortError'||seq!==request)return;
      status.box.classList.remove('rf-pending');status.content.textContent=e.message;
      const retry=el('button','rf-copy',t('حاول مجددًا','Try again'));retry.type='button';retry.onclick=()=>{if(!busy){status.box.remove();ask(q);}};status.box.append(retry);setState('error',t('تعذر الاتصال','Connection unavailable'));
    }finally{if(seq===request){busy=false;send.disabled=false;scrollFeed();}}
  }
  dialog.addEventListener('close',()=>{request++;controller?.abort();document.getElementById('rf-guide-launch')?.focus();},{once:true});dialog.showModal();scrollFeed();
}
