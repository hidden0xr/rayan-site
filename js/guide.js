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
  const welcome=el('div','rf-guide-welcome'),welcomeHead=el('h3','',t('كيف أقدر أساعدك؟','How can I help?'));
  welcome.append(welcomeHead,el('p','rf-guide-intro',t('اسألني عن أعمال ريان، أو ناقش فكرة، أو نسّق معه.','Discuss a challenge your company faces, or ask about an idea or project. I’ll show the relevant work, without making promises on Rayan’s behalf.')));
  const suggestions=el('div','rf-guide-suggestions');
  const questions=[
    [t('عندي تحدٍ في شركتي','I have a challenge at my company'),t('ساعدني أفهم كيف يمكن لريان أن يساهم في حل تحدٍ في شركتي، واسألني عما تحتاج معرفته.','Help me understand how Rayan might contribute to a challenge at my company. Ask what you need to know.'),t('ناقش معي المشكلة مرورًا بالأدلة','Discuss the problem and relevant evidence')],
    [t('أبغى أشوف دليل على قدراته','Show me evidence of his skills'),t('ما أقوى دليل على قدرات ريان التقنية؟','What demonstrates Rayan’s technical capabilities?'),t('استكشف مشاريع فعلية','Explore actual projects')],
    [t('نفكر نتعاون معه','We’re considering working together'),t('كيف يمكن لريان المساهمة في فريقنا؟','How could Rayan contribute to our team?'),t('اعرف مجالات التعاون الممكنة','Explore possible collaboration')]
  ];
  const aside=el('aside','rf-guide-evidence'),portrait=el('section','rf-portrait'),persona=el('div','rf-human'),state=el('div','rf-state'),stateDot=el('span','rf-state-dot'),stateText=el('span','','');
  const stage=el('section','rf-stage'),identity=el('div','rf-stage-identity');
  identity.append(el('div','rf-stage-name',t('راء','RAA')),el('p','',t('مساعد رقمي بالذكاء الاصطناعي','AI-powered digital assistant')));
  persona.setAttribute('aria-hidden','true');
  const fallback=el('div','rf-human-fallback');fallback.append(el('span','rf-human-letter',t('ر','R')),el('span','rf-avatar-note',t('جارٍ تجهيز الشخصية…','Loading the character…')));persona.append(fallback);
  const audio=el('button','rf-voice',t('تشغيل الصوت','Enable voice'));audio.type='button';audio.setAttribute('aria-pressed','false');audio.hidden=!('speechSynthesis' in window);
  const hideModel=el('button','rf-voice',t('إخفاء الشخصية','Hide character'));hideModel.type='button';hideModel.setAttribute('aria-pressed','false');
  const caption=el('p','rf-stage-caption',t('شخصية افتراضية، وليست صورة مطابقة لريان.','Virtual character, not a likeness of Rayan.'));
  const stageTools=el('div','rf-stage-tools');stageTools.append(audio,hideModel);
  stage.append(identity,portrait,stageTools,caption);
  let human=null,avatarAbort=null,avatarGeneration=0,voiceEnabled=false,spokenAnswer='',utterance=null,voiceGen=0;
  function stopVoice(){voiceGen++;if(utterance){try{speechSynthesis.cancel();}catch{}utterance=null;}human?.speech(false);}
  function speak(text){
    spokenAnswer=String(text||'').replace(/\[[a-z0-9-]+\]/gi,'').replace(/\*\*/g,'').trim();
    if(!voiceEnabled||!spokenAnswer)return;
    stopVoice();const lang=en?'en':'ar',voices=speechSynthesis.getVoices(),voice=voices.find(v=>v.localService&&v.lang.toLowerCase().startsWith(lang));
    if(!voice){voiceEnabled=false;audio.setAttribute('aria-pressed','false');audio.textContent=t('الصوت المحلي غير متاح','Local voice unavailable');return;}
    const generation=voiceGen,u=new SpeechSynthesisUtterance(spokenAnswer);utterance=u;u.lang=voice.lang;u.voice=voice;u.rate=.94;
    u.onstart=()=>{if(generation===voiceGen){human?.speech(true);setState('speaking',t('أتحدث الآن','Speaking'));}};
    u.onboundary=e=>{if(generation===voiceGen)human?.boundary(spokenAnswer.slice(e.charIndex,e.charIndex+(e.charLength||8)));};
    const finish=()=>{if(generation!==voiceGen)return;utterance=null;human?.speech(false);setState('answered',t('تمت الإجابة','Answered'));};
    u.onend=finish;u.onerror=finish;speechSynthesis.speak(u);
  }
  audio.onclick=()=>{voiceEnabled=!voiceEnabled;audio.setAttribute('aria-pressed',String(voiceEnabled));audio.textContent=voiceEnabled?t('إيقاف الصوت','Mute voice'):t('تشغيل الصوت','Enable voice');if(voiceEnabled&&spokenAnswer)speak(spokenAnswer);else if(!voiceEnabled){stopVoice();if(dialog.dataset.state==='speaking')setState('answered',t('تمت الإجابة','Answered'));}};
  function releaseHuman(){avatarGeneration++;avatarAbort?.abort();human?.dispose();human=null;persona.replaceChildren(fallback);}
  async function loadHuman(){
    const generation=++avatarGeneration;avatarAbort=new AbortController();const signal=avatarAbort.signal;
    persona.dataset.model='loading';fallback.lastChild.textContent=t('جارٍ تجهيز الشخصية…','Loading the character…');
    try{
      if(!('WebGL2RenderingContext' in window))throw Error('WebGL unavailable');
      const {mountHuman}=await import('/js/raa-human.js');
      if(signal.aborted||generation!==avatarGeneration)return;
      const instance=await mountHuman(persona,{signal});
      if(signal.aborted||generation!==avatarGeneration){instance.dispose();return;}
      human=instance;persona.dataset.model='ready';human.state(dialog.dataset.state);
    }catch{if(signal.aborted||generation!==avatarGeneration)return;persona.dataset.model='failed';fallback.lastChild.textContent=t('تعذر تحميل الشخصية. المحادثة تعمل.','Character unavailable. Conversation still works.');hideModel.setAttribute('aria-pressed','true');hideModel.textContent=t('إعادة تحميل الشخصية','Retry character');}
  }
  hideModel.onclick=()=>{if(hideModel.getAttribute('aria-pressed')==='true'){hideModel.setAttribute('aria-pressed','false');hideModel.textContent=t('إخفاء الشخصية','Hide character');loadHuman();}else{releaseHuman();hideModel.setAttribute('aria-pressed','true');hideModel.textContent=t('عرض الشخصية','Show character');fallback.lastChild.textContent=t('الوضع الخفيف','Lightweight mode');persona.dataset.model='off';}};
  state.setAttribute('role','status');state.append(stateDot,stateText);portrait.append(persona,state);
  const evidenceHead=el('div','rf-evidence-heading');evidenceHead.append(el('h3','',t('الأدلة','Evidence')),el('span','rf-evidence-count',''));
  const refs=el('div','rf-guide-refs');refs.id='rf-guide-refs';aside.append(evidenceHead,refs);
  const wa=[...document.querySelectorAll('#contact a[href]')].find(a=>{try{const u=new URL(a.href);return u.protocol==='https:'&&u.hostname==='wa.me';}catch{return false;}});
  if(wa){const a=el('a','rf-guide-contact',t('تواصل مباشرة مع ريان','Contact Rayan directly'));a.href=wa.href;a.target='_blank';a.rel='noopener noreferrer';a.append(el('span','rf-arrow','↗'));aside.append(a);}
  const compose=el('div','rf-guide-compose'),form=el('form','rf-guide-form'),input=el('textarea','rf-guide-input');input.rows=1;input.maxLength=1000;input.placeholder=t('اكتب سؤالك لراء…','Ask RAA a question…');input.setAttribute('aria-label',t('اكتب سؤالك…','Ask a question…'));input.required=true;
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
  form.append(input,mic,send);compose.append(form,micNotice,notice);chat.append(feed,compose);body.append(stage,chat,aside);dialog.append(head,body);document.body.append(dialog);
  let busy=false,controller,request=0;
  const setState=(mode,label)=>{dialog.dataset.state=mode;stateText.textContent=label;human?.state(mode);};
  function putWelcome(){
    feed.replaceChildren(welcome,suggestions);suggestions.replaceChildren();
    for(const [label,q,subtitle] of questions){const b=el('button','rf-question');b.type='button';const txt=el('span','rf-question-text');txt.append(el('strong','',label),el('small','',subtitle));b.append(txt,el('span','rf-question-arrow',en?'→':'←'));b.onclick=()=>ask(q);suggestions.append(b);}
  }
  function projectTitle(d){if(!d.project)return d.title;return document.querySelector('.hud__p[data-s="'+CSS.escape(d.project)+'"] .hud__t')?.textContent.trim()||d.title;}
  function evidence(items,initial=false,retrieved=false){
    refs.replaceChildren();evidenceHead.firstChild.textContent=initial?t('من أعمال ريان','Explore Rayan’s work'):retrieved?t('مراجع قيد المراجعة','Retrieved references'):t('الأدلة','Evidence');evidenceHead.lastChild.textContent=initial?'':items.length?String(items.length):'';
    if(initial){const order=(window.PROJECT_ORDER||[]).filter(k=>document.getElementById('dossier-'+k));items=[...new Set([order[0],order.at(-1)])].filter(Boolean).map(project=>({project,title:window.PROJECTS?.[project]?.en||project}));}
    if(!items.length){refs.append(el('p','rf-guide-empty',initial?t('ستظهر هنا الأعمال المرتبطة بسؤالك.','Relevant work will appear here.'):t('لم تُذكر مراجع لهذه الإجابة.','No references were cited in this answer.')));return;}
    items.forEach((d,i)=>{
      const card=el('article','rf-guide-source');card.id='rf-reference-'+(i+1);card.tabIndex=-1;
      const dossier=d.project&&document.getElementById('dossier-'+d.project);
      const image=dossier?.querySelector('.cs__shot--hero img');
      if(image?.src){const img=el('img','rf-evidence-image');img.src=image.src;img.alt=image.alt||'';img.loading='lazy';img.decoding='async';img.onerror=()=>img.remove();card.append(img);}
      const info=el('div','rf-source-info');if(!initial&&!retrieved)info.append(el('span','rf-source-number',String(i+1)));info.append(el('strong','',projectTitle(d)));card.append(info);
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
    welcome.remove();suggestions.remove();input.value='';message('visitor',q);transcript.push({role:'visitor',text:q});
    const status=message('assistant',t('أبحث في أعمال ريان…','Looking through Rayan’s work…'));status.box.classList.add('rf-pending');const progress=processPanel(status.box);progress(0);
    setState('thinking',t('أسترجع الأدلة وأحلّل سؤالك','Retrieving evidence and reasoning'));scrollFeed();controller=new AbortController();
    try{
      const r=await fetch('/api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,history,lang:en?'en':'ar',stream:true}),signal:controller.signal});
      const errorFor=code=>new Error(code===429?t('وصلنا للحد المجاني الآن. جرّب لاحقًا أو تواصل مع ريان مباشرة.','The free usage limit has been reached. Try later or contact Rayan directly.'):t('المساعد غير متاح الآن. تقدر تتواصل مع ريان مباشرة.','The assistant is unavailable. You can contact Rayan directly.'));
      if(!r.ok)throw errorFor(r.status);
      let j,matchedSummary='';
      if(r.headers.get('content-type')?.includes('application/x-ndjson')&&r.body){
        const reader=r.body.getReader(),decoder=new TextDecoder();let buf='',raw='',lastPaint=0,gotDelta=false;
        const handle=x=>{
          if(seq!==request)return;
          if(x.type==='scan'){progress(0);setState('thinking',t('أبحث في المعرفة المنشورة','Scanning published knowledge'));}
          if(x.type==='matched'){const unique=[...new Set((x.items||[]).map(projectTitle))];matchedSummary=t('استرجع '+x.items.length+' مرجعًا من '+x.total,'Retrieved '+x.items.length+' of '+x.total+' references')+(unique.length?' · '+unique.join(en?', ':'، '):'');progress(1,matchedSummary);evidence([...new Map((x.items||[]).map(d=>[d.project||d.id,d])).values()],false,true);}
          if(x.type==='compose'){progress(2,matchedSummary);setState('thinking',t('أجهّز الرد استنادًا للمراجع','Preparing the grounded response'));}
          if(x.type==='delta'){raw+=x.text;if(!gotDelta){gotDelta=true;status.box.classList.remove('rf-pending');status.box.classList.add('rf-writing');setState('writing',t('أكتب الرد الآن','Writing the response'));}const now=performance.now();if(now-lastPaint>55){status.content.textContent=raw.replace(/\[[a-z0-9-]+\]|\[[a-z0-9-]*$/gi,'').replace(/\*\*/g,'');lastPaint=now;scrollFeed();}}
          if(x.type==='done')j=x;
          if(x.type==='error')throw errorFor(x.status);
        };
        try{while(true){const {value,done}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(line)handle(JSON.parse(line));}}buf+=decoder.decode();if(buf.trim())handle(JSON.parse(buf));}finally{reader.releaseLock();}
        if(!j)throw errorFor(503);
      }else j=await r.json();
      if(seq!==request)return;
      const items=Array.isArray(j.evidence)?j.evidence:[];
      progress(3,matchedSummary||t('اكتملت الإجابة','Response complete'));status.box.classList.remove('rf-pending','rf-writing');renderText(status.content,j.answer,items);addCopy(status.box,j.answer);
      if(j.proposal)showProposal(j.proposal,status.box);
      history.push({role:'user',content:q},{role:'assistant',content:j.answer});history=history.slice(-6);
      transcript.push({role:'assistant',text:j.answer,items,proposal:j.proposal});lastEvidence=items;evidence(items);
      setState('answered',t('تمت الإجابة','Answered'));speak(j.answer);
    }catch(e){
      if(e.name==='AbortError'||seq!==request)return;
      status.box.classList.remove('rf-pending','rf-writing');status.box.querySelector('.rf-process')?.remove();status.content.textContent=e.message;evidence(lastEvidence,!lastEvidence.length);
      const retry=el('button','rf-copy',t('حاول مجددًا','Try again'));retry.type='button';retry.onclick=()=>{if(!busy){status.box.remove();ask(q);}};status.box.append(retry);setState('error',t('تعذر الاتصال','Connection unavailable'));
    }finally{if(seq===request){busy=false;send.disabled=false;scrollFeed();}}
  }
  dialog.addEventListener('close',()=>{request++;controller?.abort();stopMic();stopVoice();releaseHuman();document.getElementById('rf-guide-launch')?.focus();},{once:true});dialog.showModal();input.focus({preventScroll:true});setState('ready',t('جاهز للمحادثة','Ready to chat'));scrollFeed();
  if(navigator.connection?.saveData||navigator.deviceMemory&&navigator.deviceMemory<2){hideModel.setAttribute('aria-pressed','true');hideModel.textContent=t('عرض الشخصية','Show character');fallback.lastChild.textContent=t('الوضع الخفيف','Lightweight mode');persona.dataset.model='off';}
  else loadHuman();
}