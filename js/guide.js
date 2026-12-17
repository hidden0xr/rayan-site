const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const english=()=>document.documentElement.lang==='en';
let dialog,history=[],transcript=[],lastEvidence=[],lastQuestion='';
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
  const welcome=el('div','rf-guide-welcome'),welcomeHead=el('h3','',t('اسأل عن أعمال ريان','Ask about Rayan’s work'));
  welcome.append(welcomeHead,el('p','rf-guide-intro',t('استكشف المشاريع أو نسّق تعاونًا مع ريان.','Explore Rayan’s projects or discuss a collaboration.')));
  const suggestions=el('div','rf-guide-suggestions');
  const questions=[
    [t('عندي تحدٍ في شركتي','I have a challenge at my company'),t('ساعدني أفهم كيف يمكن لريان أن يساهم في حل تحدٍ في شركتي، واسألني عما تحتاج معرفته.','Help me understand how Rayan might contribute to a challenge at my company. Ask what you need to know.'),t('ناقش معي المشكلة مرورًا بالأدلة','Discuss the problem and relevant evidence')],
    [t('أبغى أشوف دليل على قدراته','Show me evidence of his skills'),t('ما أقوى دليل على قدرات ريان التقنية؟','What demonstrates Rayan’s technical capabilities?'),t('استكشف مشاريع فعلية','Explore actual projects')],
    [t('نفكر نتعاون معه','We’re considering working together'),t('كيف يمكن لريان المساهمة في فريقنا؟','How could Rayan contribute to our team?'),t('اعرف مجالات التعاون الممكنة','Explore possible collaboration')]
  ];
  const aside=el('aside','rf-guide-evidence'),state=el('div','rf-state'),stateText=el('span','');
  state.setAttribute('role','status');state.append(stateText);heading.append(state);
  const audio=el('button','rf-voice',t('الصوت','Voice'));audio.type='button';audio.setAttribute('aria-pressed','false');audio.hidden=!('speechSynthesis' in window);controls.prepend(audio);
  let voiceEnabled=false,spokenAnswer='',utterance=null,voiceGen=0;
  function stopVoice(){voiceGen++;if(utterance){try{speechSynthesis.cancel();}catch{}utterance=null;}}
  function speak(text){
    spokenAnswer=String(text||'').replace(/\[[a-z0-9-]+\]/gi,'').replace(/\*+/g,'').trim();
    if(!voiceEnabled||!spokenAnswer)return;
    stopVoice();const lang=en?'en':'ar',voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith(lang));
    if(!voice){voiceEnabled=false;audio.setAttribute('aria-pressed','false');audio.textContent=t('الصوت غير متاح','Voice unavailable');return;}
    const generation=voiceGen,u=new SpeechSynthesisUtterance(spokenAnswer);utterance=u;u.lang=voice.lang;u.voice=voice;u.rate=.94;
    u.onstart=()=>{if(generation===voiceGen)setState('speaking',t('قراءة الرد','Reading answer'));};
    const finish=()=>{if(generation!==voiceGen)return;utterance=null;setState('answered',t('تمت الإجابة','Answered'));};
    u.onend=finish;u.onerror=finish;speechSynthesis.speak(u);
  }
  audio.onclick=()=>{voiceEnabled=!voiceEnabled;audio.setAttribute('aria-pressed',String(voiceEnabled));audio.textContent=voiceEnabled?t('إيقاف الصوت','Mute'):t('الصوت','Voice');if(voiceEnabled&&spokenAnswer)speak(spokenAnswer);else if(!voiceEnabled){stopVoice();if(dialog.dataset.state==='speaking')setState('answered',t('تمت الإجابة','Answered'));}};
  const evidenceHead=el('div','rf-evidence-heading');evidenceHead.append(el('h3','',t('الأدلة','Evidence')),el('span','rf-evidence-count',''));
  const refs=el('div','rf-guide-refs');refs.id='rf-guide-refs';aside.append(evidenceHead,refs);
  let contactLink;
  const wa=[...document.querySelectorAll('#contact a[href]')].find(a=>{try{const u=new URL(a.href);return u.protocol==='https:'&&u.hostname==='wa.me';}catch{return false;}});
  if(wa){const a=el('a','rf-guide-contact',t('تواصل مباشرة مع ريان','Contact Rayan directly'));a.href=wa.href;a.target='_blank';a.rel='noopener noreferrer';a.append(el('span','rf-arrow','↗'));contactLink=a;}
  const compose=el('div','rf-guide-compose'),quick=el('div','rf-guide-quick'),form=el('form','rf-guide-form'),input=el('textarea','rf-guide-input');input.rows=1;input.maxLength=1000;input.placeholder=t('اكتب سؤالك لراء…','Ask RAA a question…');input.setAttribute('aria-label',t('اكتب سؤالك…','Ask a question…'));input.required=true;
  const send=el('button','rf-guide-send');send.type='submit';send.setAttribute('aria-label',t('إرسال','Send'));send.append(el('span','',t('إرسال','Send')),el('span','rf-send-icon','↑'));
  const notice=el('small','rf-guide-notice',t('راء مساعد AI وليس ريان شخصيًا. تُرسل الأسئلة إلى المودل؛ تجنب البيانات الحساسة.','RAA is AI, not Rayan himself. Questions go to the model; avoid sensitive information.'));
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  let recognition=null,micActive=false;
  const mic=el('button','rf-mic',t('إملاء','Dictate'));mic.type='button';mic.setAttribute('aria-pressed','false');mic.hidden=!Recognition;
  mic.title=t('يحوّل متصفحك الكلام إلى نص، وقد يستخدم خدمة خارجية. تراجع النص قبل الإرسال.','Your browser transcribes speech and may use an external service. Review the text before sending.');
  const micNotice=el('span','rf-mic-notice');micNotice.setAttribute('role','status');
  function stopMic(){if(recognition){try{recognition.abort();}catch{}recognition=null;}micActive=false;mic.setAttribute('aria-pressed','false');mic.textContent=t('إملاء','Dictate');}
  mic.onclick=()=>{
    if(micActive){stopMic();micNotice.textContent='';return;}
    if(!Recognition||busy)return;
    stopVoice();
    const r=new Recognition();recognition=r;r.lang=en?'en-US':'ar-SA';r.continuous=false;r.interimResults=false;
    r.onstart=()=>{if(recognition!==r)return;micActive=true;mic.setAttribute('aria-pressed','true');mic.textContent=t('إيقاف','Stop');micNotice.textContent=t('استمع الآن. راجع النص قبل الإرسال.','Listening. Review the text before sending.');setState('listening',t('أستمع إليك','Listening'));};
    r.onresult=e=>{if(recognition!==r)return;const spoken=Array.from(e.results).map(x=>x[0].transcript).join(' ');input.value=(input.value+' '+spoken).trim().slice(0,1000);micNotice.textContent=t('راجع النص ثم أرسله.','Review the text, then send it.');};
    r.onerror=()=>{if(recognition===r)micNotice.textContent=t('تعذر الإملاء. يمكنك الكتابة.','Dictation unavailable. You can type.');};
    r.onend=()=>{if(recognition!==r)return;stopMic();if(!busy)setState('ready',t('جاهز للمحادثة','Ready to chat'));};
    try{micNotice.textContent=t('قد يستخدم المتصفح خدمة للتعرّف على الكلام.','Your browser may use a speech recognition service.');r.start();}catch{stopMic();micNotice.textContent=t('تعذر الإملاء. يمكنك الكتابة.','Dictation unavailable. You can type.');}
  };
  const requestButton=el('button','rf-quick-action',t('طلب عمل أو اجتماع','Project or meeting request'));requestButton.type='button';requestButton.onclick=()=>openRequest();
  const cvButton=el('button','rf-quick-action',t('السيرة الذاتية','Résumé'));cvButton.type='button';cvButton.onclick=()=>showCV();
  quick.append(requestButton,cvButton);
  form.append(input,mic,send);compose.append(quick,form,micNotice,notice);if(contactLink)compose.append(contactLink);chat.append(feed,compose);body.append(chat);dialog.append(head,body);document.body.append(dialog);
  let busy=false,controller,request=0;
  const setState=(mode,label)=>{dialog.dataset.state=mode;stateText.textContent=label;};
  function putWelcome(){
    feed.replaceChildren(welcome,suggestions);suggestions.replaceChildren();
    for(const [label,q,subtitle] of questions){const b=el('button','rf-question');b.type='button';const txt=el('span','rf-question-text');txt.append(el('strong','',label),el('small','',subtitle));b.append(txt,el('span','rf-question-arrow',en?'→':'←'));b.onclick=()=>ask(q);suggestions.append(b);}
  }
  function projectTitle(d){if(d.id?.startsWith('cv-'))return document.querySelector('#'+CSS.escape(d.id)+' h3')?.textContent.trim()||t('السيرة الذاتية','Résumé');if(!d.project)return d.title;return document.querySelector('.hud__p[data-s="'+CSS.escape(d.project)+'"] .hud__t')?.textContent.trim()||d.title;}
  function evidence(items,initial=false,retrieved=false){
    aside.remove();refs.replaceChildren();if(initial||!items.length||retrieved)return;feed.append(aside);evidenceHead.lastChild.textContent=String(items.length);
    items.forEach((d,i)=>{
      const card=el('article','rf-guide-source');card.id='rf-reference-'+(i+1);card.tabIndex=-1;
      const dossier=d.project&&document.getElementById('dossier-'+d.project);
      const info=el('div','rf-source-info');info.append(el('span','rf-source-number',String(i+1)));info.append(el('strong','',projectTitle(d)));card.append(info);
      if(dossier){const b=el('button','rf-source-link',t('عرض دراسة المشروع','Read the case study'));b.type='button';b.append(el('span','','↗'));b.onclick=()=>{dialog.close();dossier.showModal();};card.append(b);}
      else if(d.id?.startsWith('cv-')){const b=el('button','rf-source-link',t('عرض السيرة','View résumé'));b.type='button';b.onclick=()=>{dialog.close();(document.getElementById(d.id)||document.getElementById('resume'))?.scrollIntoView();};card.append(b);}
      else if(d.id==='career'||d.id==='profile'){const b=el('button','rf-source-link',t('عرض المسار','View the journey'));b.type='button';b.onclick=()=>{dialog.close();document.getElementById('path')?.scrollIntoView();};card.append(b);}
      if(d.excerpt){const excerpt=el('p','rf-source-excerpt',d.excerpt);card.append(excerpt);}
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
    const clean=String(text).replace(/\*+/g,'');
    for(const part of clean.split(/(\[[a-z0-9-]+\])/gi)){
      const id=part.slice(1,-1),n=ids.get(id);
      if(n){const b=el('button','rf-citation',String(n));b.type='button';b.setAttribute('aria-label',t('عرض الدليل ','View evidence ')+n);b.onclick=()=>{evidence(items);lastEvidence=items;const card=document.getElementById('rf-reference-'+n);card?.scrollIntoView({block:'nearest',behavior:'auto'});card?.focus({preventScroll:true});};node.append(b);}
      else if(!/^\[[a-z0-9-]+\]$/i.test(part))node.append(document.createTextNode(part));
    }
  }
  function scrollFeed(){feed.scrollTop=feed.scrollHeight;}
  function showCV(){
    welcome.remove();suggestions.remove();
    const box=message('assistant','').box;
    box.querySelector('.rf-msg-content').textContent=t('سيرة ريان الذاتية باللغتين. تقدر تحمل الملف الأصلي أو تطّلع على الخبرات والمهارات داخل الموقع.','Rayan’s résumé in both languages. Download an original PDF or explore his experience and skills on the website.');
    const actions=el('div','rf-guide-quick');
    const cv=document.getElementById('resume');
    for(const link of cv?.querySelectorAll('[data-resume-file]:not([hidden])')||[]){const a=el('a','rf-quick-action',link.textContent);a.href=link.href;actions.append(a);}
    const view=el('button','rf-quick-action',t('عرض السيرة التفاعلية','View interactive résumé'));view.type='button';view.onclick=()=>{dialog.close();cv?.scrollIntoView();};actions.append(view);box.append(actions);scrollFeed();
  }
  function openRequest(prefill=''){
    if(busy)return;
    welcome.remove();suggestions.remove();aside.remove();
    feed.querySelector('.rf-direct-request')?.remove();
    const box=el('section','rf-request rf-direct-request');box.append(el('h3','',t('وش تحتاج من ريان؟','What would you like to discuss?')),el('p','rf-request-note',t('اكتب التفاصيل اللي يحتاجها ريان للمتابعة. الطلب يوصل إلى الاستوديو بعد موافقتك، والموعد يؤكد مع ريان شخصيًا.','Share what Rayan needs to follow up. Your request reaches his Studio after your approval; he confirms timing personally.')));
    const f=el('form','rf-request-form');
    function field(label,control){const l=el('label','rf-request-field');l.append(el('span','',label),control);f.append(l);return control;}
    const kind=el('select');for(const [value,label] of [['project',t('مشروع أو خدمة','Project or service')],['meeting',t('اجتماع أو استشارة','Meeting or consultation')],['hiring',t('فرصة وظيفية','Career opportunity')],['collaboration',t('تعاون','Collaboration')],['other',t('أخرى','Other')]]){const option=el('option','',label);option.value=value;kind.append(option);}
    if(/(?:\b(?:appointment|meeting|consultation)\b|موعد|اجتماع|استشارة)/iu.test(prefill))kind.value='meeting';
    field(t('نوع الطلب','Request type'),kind);
    const booking=el('a','rf-quick-action',t('عرض المواعيد المتاحة','View available appointments'));
    booking.hidden=true;
    booking.target='_blank';
    booking.rel='noopener noreferrer';
    f.append(booking);
    const updateBooking=()=>{booking.hidden=kind.value!=='meeting'||!booking.hasAttribute('href');};
    kind.addEventListener('change',updateBooking);
    fetch('/api/guide').then(r=>r.ok?r.json():null).then(data=>{
      if(!/^https:\/\/(?:calendar\.app\.google|calendar\.google\.com)\//.test(data?.booking||''))return;
      booking.href=data.booking;
      updateBooking();
    }).catch(()=>{});
    const details=field(t('وصف الطلب','What do you need?'),el('textarea'));details.required=true;details.minLength=10;details.maxLength=1200;details.rows=3;details.value=prefill.slice(0,1000);details.placeholder=t('مثال: نحتاج نظامًا لإدارة طلبات العملاء...','Example: We need a customer request management system...');
    const name=field(t('اسمك أو الجهة (اختياري)','Name or company (optional)'),el('input'));name.maxLength=120;
    const timing=field(t('التوقيت المفضل (اختياري)','Preferred timing (optional)'),el('input'));timing.maxLength=300;timing.placeholder=t('مثال: الأسبوع القادم','Example: next week');
    const whatsApp=[...document.querySelectorAll('a[href^="https://wa.me/"]')].find(a=>/^https:\/\/wa\.me\/\d+/.test(a.href))?.href;
    const direct=whatsApp?el('a','rf-quick-action',t('التواصل عبر واتساب','Contact via WhatsApp')):null;
    if(direct){direct.href=whatsApp;direct.target='_blank';direct.rel='noopener noreferrer';}
    const next=el('button','rf-review',t('راجع الطلب','Review request'));next.type='submit';const feedback=el('p','rf-request-note');feedback.setAttribute('role','status');f.append(next,feedback);if(direct)f.append(direct);box.append(f);feed.append(box);
    f.onsubmit=async e=>{e.preventDefault();next.disabled=true;feedback.textContent=t('جارٍ تجهيز الطلب…','Preparing the request…');try{const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'prepare-request',draft:{kind:kind.value,summary:details.value,name:name.value,preferred:timing.value}})});const proposal=await r.json();if(!r.ok||!proposal.ticket)throw Error();const container=el('div');box.replaceWith(container);showProposal(proposal,container);scrollFeed();}catch{feedback.textContent=t('تعذر تجهيز الطلب. جرّب بعد قليل أو تواصل عبر واتساب.','Could not prepare the request. Try again or use WhatsApp.');next.disabled=false;}};
    details.focus({preventScroll:true});scrollFeed();
  }
  function showProposal(proposal,container){
    if(!proposal?.draft||!proposal.ticket)return;
    const d=proposal.draft,kindLabels={project:t('مشروع','Project'),meeting:t('موعد','Meeting'),hiring:t('فرصة مهنية','Career opportunity'),collaboration:t('تعاون','Collaboration'),other:t('طلب تنسيق','Coordination request')};
    const box=el('section','rf-request rf-agent-card');box.append(el('h3','',t('جهّزت لك الطلب','Your request is ready')),el('p','rf-request-note',t('راجع التفاصيل المستخلصة من محادثتنا، ثم أضف وسيلة التواصل. لن يصل شيء لريان إلا بموافقتك.','Review the details from our conversation and add a contact method. Nothing is sent to Rayan until you approve.')));
    const brief=el('dl','rf-agent-brief');
    for(const [label,value] of [[t('نوع الطلب','Request type'),kindLabels[d.kind]],[t('الملخص','Summary'),d.summary],[t('الاسم / الجهة','Name / company'),d.name],[t('التوقيت المفضل','Preferred timing'),d.preferred]])if(value){brief.append(el('dt','',label),el('dd','',value));}
    box.append(brief);
    const form=el('form','rf-request-form'),contactLabel=el('label','rf-request-field'),contact=el('input');contact.required=true;contact.maxLength=160;contact.placeholder=t('رقم واتساب أو بريد إلكتروني','WhatsApp number or email');contact.autocomplete='off';contactLabel.append(el('span','',t('وسيلة التواصل التي تفضّلها','Your preferred contact method')),contact);
    const consent=el('label','rf-agent-consent'),check=el('input');check.type='checkbox';check.required=true;consent.append(check,el('span','',t('أوافق على إرسال تفاصيل الطلب ووسيلة التواصل إلى ريان وحفظها في استوديوه الخاص.','I agree to share this request and contact method with Rayan and store them in his private Studio.')));
    const submit=el('button','rf-review',t('إرسال الطلب لريان','Send request to Rayan'));submit.type='submit';const feedback=el('p','rf-request-note');feedback.setAttribute('role','status');
    form.append(contactLabel,consent,submit,feedback);
    box.append(form);container.append(box);
    form.onsubmit=async e=>{
      e.preventDefault();if(!check.checked)return;submit.disabled=true;feedback.textContent=t('أرسل الطلب إلى الاستوديو…','Sending your request to Studio…');
      try{const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'submit-request',ticket:proposal.ticket,contact:contact.value,consent:true})});const j=await r.json();if(!r.ok||!j.id)throw Error();form.replaceChildren(el('p','rf-request-success',t('وصل طلبك إلى ريان في الاستوديو.','Your request has arrived in Rayan’s Studio.')),el('p','rf-request-note',t('سيتواصل معك عند مراجعة الطلب. هذا ليس تأكيدًا لموعد أو عقد.','Rayan can follow up after reviewing it. No appointment or contract has been confirmed.')),el('p','rf-request-note',t('رقم الطلب: ','Request ID: ')+j.id));setState('answered',t('تم تسليم الطلب','Request delivered'));}
      catch{feedback.textContent=t('تعذر إرسال الطلب. حاول مجددًا أو تواصل مع ريان مباشرة.','The request could not be delivered. Try again or contact Rayan directly.');submit.disabled=false;}
    };
  }
  function processPanel(box){
    const pane=el('div','rf-process'),steps=[t('استرجاع الأعمال','Retrieving work'),t('اختيار المراجع','Matching evidence'),t('صياغة الرد','Writing response')],labels=[];
    for(const s of steps){const x=el('div','rf-process-step');x.append(el('i','rf-process-dot'),el('span','',s));labels.push(x);pane.append(x);}
    const detail=el('div','rf-process-detail');pane.append(detail);box.insertBefore(pane,box.querySelector('.rf-msg-content'));
    return (stage,text='')=>{labels.forEach((x,i)=>{x.dataset.step=i<stage?'done':i===stage?'active':'waiting';});detail.textContent=text;};
  }
  function addCopy(box,text){const b=el('button','rf-copy',t('نسخ الرد','Copy answer'));b.type='button';b.onclick=async()=>{try{await navigator.clipboard.writeText(text.replace(/\[[a-z0-9-]+\]/gi,''));b.textContent=t('تم النسخ','Copied');}catch{b.textContent=t('حدد النص لنسخه','Select text to copy');}};box.append(b);}
  function start(){stopMic();micNotice.textContent='';stopVoice();spokenAnswer='';history=[];transcript=[];lastEvidence=[];lastQuestion='';putWelcome();evidence([],true);setState('ready',t('جاهز للمحادثة','Ready to chat'));}
  reset.onclick=()=>{request++;controller?.abort();busy=false;send.disabled=false;start();input.focus();};
  if(transcript.length){for(const m of transcript){const a=message(m.role,m.text,m.items);if(m.role==='assistant'){addCopy(a.box,m.text);if(m.proposal)showProposal(m.proposal,a.box);}}evidence(lastEvidence);setState('ready',t('جاهز للمحادثة','Ready to chat'));scrollFeed();}
  else start();
  input.addEventListener('focus',()=>{if(!busy)setState('listening',t('أسمعك','Listening'));});
  input.addEventListener('blur',()=>{if(!busy&&dialog.dataset.state==='listening')setState('ready',t('جاهز للمحادثة','Ready to chat'));});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}});
  form.onsubmit=e=>{e.preventDefault();ask(input.value);};
  async function ask(value){
    const q=value.trim();if(!q||busy)return;busy=true;send.disabled=true;const seq=++request;lastQuestion=q;stopMic();micNotice.textContent='';stopVoice();
    welcome.remove();suggestions.remove();aside.remove();input.value='';message('visitor',q);transcript.push({role:'visitor',text:q});
    const status=message('assistant',t('أبحث في أعمال ريان…','Looking through Rayan’s work…'));status.box.classList.add('rf-pending');const progress=processPanel(status.box);progress(0);
    setState('thinking',t('أسترجع الأدلة وأحلّل سؤالك','Retrieving evidence and reasoning'));scrollFeed();controller=new AbortController();
    try{
      const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,history,lang:en?'en':'ar',stream:true}),signal:controller.signal});
      const errorFor=code=>new Error(code===429?t('المحادثة غير متاحة مؤقتًا. تقدر ترسل طلب متابعة من هنا.','Chat is temporarily unavailable. You can still submit a request here.'):t('تعذر الاتصال بالمساعد. يمكنك إرسال طلب متابعة أو التواصل عبر واتساب.','The assistant is unavailable. Submit a request or contact Rayan on WhatsApp.'));
      if(!r.ok)throw errorFor(r.status);
      let j,matchedSummary='';
      if(r.headers.get('content-type')?.includes('application/x-ndjson')&&r.body){
        const reader=r.body.getReader(),decoder=new TextDecoder();let buf='',raw='',lastPaint=0,gotDelta=false;
        const handle=x=>{
          if(seq!==request)return;
          if(x.type==='scan'){progress(0);setState('thinking',t('أبحث في المعرفة المنشورة','Scanning published knowledge'));}
          if(x.type==='matched'){const unique=[...new Set((x.items||[]).map(projectTitle))];matchedSummary=t('استرجع '+x.items.length+' مرجعًا من '+x.total,'Retrieved '+x.items.length+' of '+x.total+' references')+(unique.length?' · '+unique.join(en?', ':'، '):'');progress(1,matchedSummary);}
          if(x.type==='compose'){progress(2,matchedSummary);setState('thinking',t('أجهّز الرد استنادًا للمراجع','Preparing the grounded response'));}
          if(x.type==='delta'){raw+=x.text;if(!gotDelta){gotDelta=true;status.box.classList.remove('rf-pending');status.box.classList.add('rf-writing');setState('writing',t('أكتب الرد الآن','Writing the response'));}const now=performance.now();if(now-lastPaint>55){status.content.textContent=raw.replace(/\[[a-z0-9-]+\]|\[[a-z0-9-]*$/gi,'').replace(/\*+/g,'');lastPaint=now;scrollFeed();}}
          if(x.type==='done')j=x;
          if(x.type==='error')throw errorFor(x.status);
        };
        try{while(true){const {value,done}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(line)handle(JSON.parse(line));}}buf+=decoder.decode();if(buf.trim())handle(JSON.parse(buf));}finally{reader.releaseLock();}
        if(!j)throw errorFor(503);
      }else j=await r.json();
      if(seq!==request)return;
      const items=Array.isArray(j.evidence)?j.evidence:[];
      progress(3,matchedSummary||t('اكتملت الإجابة','Response complete'));status.box.classList.remove('rf-pending','rf-writing');renderText(status.content,j.answer,items);addCopy(status.box,j.answer);
      if(j.mode==='reference'){
        const actions=el('div','rf-guide-quick'),req=el('button','rf-quick-action',t('جهّز طلب متابعة','Prepare a request'));req.type='button';req.onclick=()=>openRequest(q);actions.append(req);status.box.append(actions);
        setState('reference',t('بحث في المصادر','Reference search'));
      }
      if(j.proposal)showProposal(j.proposal,status.box);
      history.push({role:'user',content:q},{role:'assistant',content:j.answer});history=history.slice(-6);
      transcript.push({role:'assistant',text:j.answer,items,proposal:j.proposal});lastEvidence=items;evidence(items);
      setState(j.mode==='reference'?'reference':'answered',j.mode==='reference'?t('بحث في المصادر','Reference search'):t('تمت الإجابة','Answered'));speak(j.answer);
    }catch(e){
      if(e.name==='AbortError'||seq!==request)return;
      status.box.classList.remove('rf-pending','rf-writing');status.box.querySelector('.rf-process')?.remove();status.content.textContent=e.message;evidence(lastEvidence,!lastEvidence.length);
      const retry=el('button','rf-copy',t('حاول مجددًا','Try again'));retry.type='button';retry.onclick=()=>{if(!busy){status.box.remove();ask(q);}};const direct=el('button','rf-copy',t('إرسال طلب بدلًا من ذلك','Submit a request instead'));direct.type='button';direct.onclick=()=>openRequest(q);status.box.append(retry,direct);setState('error',t('تعذر الاتصال','Connection unavailable'));
    }finally{if(seq===request){busy=false;send.disabled=false;scrollFeed();}}
  }
  dialog.addEventListener('close',()=>{request++;controller?.abort();stopMic();stopVoice();document.getElementById('rf-guide-launch')?.focus();},{once:true});dialog.showModal();input.focus({preventScroll:true});setState('ready',t('جاهز للمحادثة','Ready to chat'));scrollFeed();
}
