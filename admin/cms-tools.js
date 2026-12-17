/* The editor works on the existing, versioned HTML document. No public content
   is rewritten or published until the owner explicitly publishes a draft. */
(() => {
  'use strict';
  const DEFAULT_SHOTS = {
    hom: [['wifada-dash','desk',0,0,0,0,0,0],['wifada-screen','desk',1350,560,-1000,-22,0,1],['wifada-forms','desk',-1400,-520,-800,20,0,5],['wifada-insp','phone',880,-420,420,-14,1,1],['wifada-guide','phone',-940,420,260,16,2,0]],
    pjp: [['pjp-op','desk',0,0,0,0,1,0],['pjp-portal','phone',980,300,380,-16,0,0],['pjp-docs','phone',-1020,-200,300,18,0,2],['pjp-field','desk',-300,760,-1300,6,1,5]],
    cmp: [['cmp-main','desk',0,0,0,0,0,0],['cmp-low','desk',1250,-560,-900,-20,0,0]],
    raqeeb: [['raq-main','desk',0,0,0,0,0,0],['raq-low','crop',-1150,-520,420,16,0,0]],
    eco: [['eco-dash','desk',0,0,0,0,0,0],['eco-sim','desk',1350,520,-1000,-22,0,1],['eco-ana','desk',-1380,-480,-900,20,0,2]]
  };
  const positions = [[0,0,0,0],[1350,510,-1000,-22],[-1350,-510,-850,20],[900,-420,420,-14],[-940,420,260,16],[-300,760,-1300,6]];
  const pars = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };
  const slug = () => 'project-' + crypto.randomUUID().slice(0,12);
  const safeUrl = v => { if (!v.trim()) return ''; try { const u=new URL(v); return u.protocol==='https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const shots = p => pars(p.dataset.shots, DEFAULT_SHOTS[p.dataset.s] || []).map(a=>[...a]);
  const shotInfo = p => pars(p.dataset.shotInfo, {});
  const putShots = (p, rows) => { p.dataset.shots=JSON.stringify(rows.map((r,i)=>[r[0],r[1],...positions[i],r[6],r[7]])); };
  // Build the opt-in schedule from explicitly linked screens; use the project URL
  // only for the first screenshot. Do not replace editorial images with copies of a homepage.
  function capturePlan(doc){
    const out=[];
    for(const p of doc.querySelectorAll('.hud__p--proj')){
      if(p.dataset.hidden==='true'||p.dataset.autoShots!=='true')continue;
      const info=shotInfo(p), rows=shots(p);
      const root=p.dataset.live||p.querySelector('.hud__acts a[href]')?.getAttribute('href')||({hom:'https://housing-field-ops-demo.vercel.app',pjp:'https://pilgrim-journey-portal-demo.vercel.app'}[p.dataset.s]||'');
      rows.forEach((r,i)=>{const u=safeUrl(info[r[0]]?.url||(i===0?root:''));if(u)out.push({path:'img/shots/'+r[0]+'.webp',url:u,device:r[1]==='phone'?'phone':'desk'});});
    }
    return out;
  }
  const encodeText = s => { const e=document.createElement('span'); e.textContent=s; return e.innerHTML; };

  // Translation stays in Chrome when its built-in local model is available.
  // The owner can always correct a translation. Failures are never silently accepted.
  const trans = new Map();
  async function translator(from,to) {
    if (!('Translator' in self)) throw Error('هذا المتصفح لا يدعم الترجمة المدمجة. افتح الاستوديو في Chrome حديث.');
    const k=from+to;
    if (!trans.has(k)) {
      const options={sourceLanguage:from,targetLanguage:to};
      trans.set(k,(async()=>{
        if (await Translator.availability(options)==='unavailable') throw Error('زوج اللغات غير متاح على هذا الجهاز');
        return Translator.create(options);
      })().catch(e=>{trans.delete(k);throw e}));
    }
    return trans.get(k);
  }
  let hostedAPI=null;
  function configure(api){hostedAPI=api;}
  async function translateText(value,from,to){
    try{return await (await translator(from,to)).translate(value);}
    catch(localError){if(!hostedAPI)throw localError;try{const r=await hostedAPI('translate',{text:value,source:from,target:to});const e=document.createElement('textarea');e.innerHTML=r.text;return e.value;}catch{throw localError;}}
  }
  async function translate(value,from,to,html=false) {
    if (!value.trim()) return '';
    if (!html) return translateText(value,from,to);
    const d=new DOMParser().parseFromString(value,'text/html');
    const walker=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT);
    const nodes=[]; while(walker.nextNode()) nodes.push(walker.currentNode);
    if (!nodes.some(n=>n.textContent.trim())) return value;
    for(const n of nodes) if(n.textContent.trim()) n.textContent=await translateText(n.textContent,from,to);
    return d.body.innerHTML;
  }
  const pending = new Map();
  const mediaTasks = new Set();
  const keyFor = (el,kind) => { let o=el.__translationKeys; if(!o){o={};Object.defineProperty(el,'__translationKeys',{value:o});} return o[kind]||(o[kind]={}); };
  function pair({key, value, from='ar', html=false, set, feedback=()=>{}, done=()=>{}}) {
    const prev=pending.get(key); if(prev) clearTimeout(prev.timer);
    const j={state:'pending',value}; pending.set(key,j);feedback('تجري الترجمة…');
    j.run=()=>j.promise||(j.promise=(async()=>{
      if(pending.get(key)!==j) return;
      try {
        const r=await translate(value,from,from==='ar'?'en':'ar',html);
        if(pending.get(key)!==j) return;
        if(value.trim()&&!r.trim()) throw Error('الترجمة فارغة');
        set(r);pending.delete(key);feedback('تمت الترجمة · راجع الدقة');done();
      } catch(e){if(pending.get(key)===j){j.state='error';feedback('تعذرت الترجمة: '+e.message+' — صحح الحقل المقابل أو أعد المحاولة.');}}
    })());
    j.timer=setTimeout(j.run,650);
  }
  function manual(key,value,source) {
    const j=pending.get(key); if(j)clearTimeout(j.timer);
    if(typeof value==='string' && !value.trim() && String(source||'').trim()){
      const invalid={state:'error',run:async()=>{}};pending.set(key,invalid);return false;
    }
    pending.delete(key);return true;
  }
  async function init() { await translator('ar','en'); for(const j of pending.values()) if(j.state==='error'&&j.value!==undefined){j.promise=null;j.run();} }
  async function finish() {
    // Flush queued edits; a failed or empty translation prevents publication.
    await Promise.all([...mediaTasks]);
    const tasks=[...pending.values()];tasks.forEach(j=>clearTimeout(j.timer));
    await Promise.all(tasks.map(j=>j.run()));
    if(pending.size) throw Error('توجد نصوص لم تكتمل ترجمتها. راجع الحقول باللغتين قبل النشر.');
  }
  function addProject(doc){
    if(doc.querySelectorAll('.hud__p--proj').length>=10)throw Error('Project limit reached');
      const k=slug(), p=doc.createElement('div');
      p.className='hud__p hud__p--proj';p.dataset.s=k;p.dataset.custom='true';p.style.cssText='--cbg:#0a0f1c;--cac:#ffae3b';
      p.innerHTML='<p class="hud__n mono"><b>00</b> / 00 · <span data-en="Project">مشروع</span></p><h2 class="hud__t" data-en="New project">مشروع جديد</h2><p class="hud__copy" data-en="Describe the problem and your contribution.">صف المشكلة ومساهمتك.</p><dl class="facts hud__facts"><div><dt data-en="Role">دوري</dt><dd data-en="My contribution">مساهمتي</dd></div><div><dt data-en="Stage">المرحلة</dt><dd data-en="Prototype">نموذج أولي</dd></div><div><dt data-en="Stack">التقنيات</dt><dd data-en="Not specified">غير محددة</dd></div></dl><div class="hud__acts"><button class="act" type="button" data-en="Case study">تفاصيل المشروع</button><a class="act act--main" data-en="Visit project" target="_blank" rel="noopener noreferrer">زيارة المشروع</a></div>';
      p.querySelector('button').dataset.study=k;
      const d=doc.createElement('dialog');d.id='dossier-'+k;d.className='dossier';d.setAttribute('aria-label','مشروع جديد');d.setAttribute('data-lenis-prevent','');
      d.innerHTML='<header class="dossier__h"><h3 class="led" data-en="New project">مشروع جديد</h3><button class="dossier__x" type="button" data-close aria-label="إغلاق" data-en-label="Close">✕</button></header><div class="study"><section><h4 data-en="Problem">المشكلة</h4><p data-en="Describe the context.">صف السياق.</p></section><section><h4 data-en="Solution">الحل</h4><p data-en="Describe your work.">صف ما نفّذته.</p></section><section class="study__honest"><h4 data-en="Current stage">المرحلة الحالية</h4><p data-en="Describe the tested outcomes and limitations.">اذكر النتائج التي تحققت والقيود.</p></section></div>';
      p.dataset.shots=JSON.stringify([]);doc.querySelector('#hud [data-s="end"]').before(p);doc.querySelector('#path').before(d);
    return {p,d};
  }
  function renumberProjects(doc){
    const active=[...doc.querySelectorAll('.hud__p--proj')].filter(p=>p.dataset.hidden!=='true');
    active.forEach((p,i)=>{const n=p.querySelector('.hud__n');if(n){const b=n.querySelector('b');if(b)b.textContent=String(i+1).padStart(2,'0');for(const x of n.childNodes)if(x.nodeType===3&&x.textContent.includes('/'))x.textContent=' / '+String(active.length).padStart(2,'0')+' · ';}
      const label=doc.getElementById('dossier-'+p.dataset.s)?.querySelector('.dossier__h > p');if(label){const n=String(i+1).padStart(2,'0');label.textContent='ملف المشروع · '+n;label.dataset.en='Case file · '+n;}});
    const start=doc.querySelector('.brief__acts [data-goto]');if(start)start.dataset.goto=active[0]?.dataset.s||'end';
  }
  function projectManager(ctx, root) {
    const {doc, h, $, $$, changes, S, encodeImage, fileUrl, refresh, touch, reload, collect, go, toast, api}=ctx;
    const panels=()=>$$('.hud__p--proj',doc);
    const edit=(p)=>{ collect(); touch(); reload(); };
    const renumber=()=>renumberProjects(doc);
    function mutate(){renumber();edit();go('projects');}
    const intro=h('<div class="card"><h3>المشاريع</h3><p class="mute">أضف ورتّب وأخفِ المشاريع، وعدّل صورها وبياناتها دون فتح الكود. التغييرات مسودة إلى أن تنشرها.</p><button class="btn pri" type="button">＋ مشروع جديد</button></div>');
    root.append(intro);
    const setup=h('<div class="card"><button class="btn" type="button">تهيئة الترجمة المحلية AR → EN</button><p class="mute" role="status"></p></div>');
    root.append(setup);$('button',setup).onclick=async()=>{const m=$('p',setup);m.textContent='جاري التهيئة…';try{await init();m.textContent='الترجمة جاهزة';}catch(e){m.textContent=e.message;}};

    $('button',intro).onclick=()=>{
      if(panels().length>=10)return toast('الحد الحالي عشرة مشاريع للحفاظ على أداء العالم الثلاثي الأبعاد.','bad');
      addProject(doc);mutate();
    };
    function field(card,label,value,handler,opts={}) {
      const box=h('<div style="margin:9px 0"><label class="f"></label></div>');
      $('label',box).textContent=label;const input=h(opts.big?'<textarea rows="3"></textarea>':'<input type="text">');
      if(opts.ltr)input.dir='ltr';input.value=value||'';box.append(input);card.append(box);
      input.oninput=()=>handler(input.value,input);return input;
    }
    function textPair(card,label,el,kind='html'){
      if(!el)return;const ar=field(card,label+' · AR',el.innerHTML,()=>{},{big:true});
      const en=field(card,label+' · EN',el.dataset.en||el.textContent,()=>{},{big:true,ltr:true});
      const msg=h('<small class="mute" role="status"></small>');card.append(msg);
      const key=keyFor(el,kind);
      const related=el.matches('.hud__t')?doc.getElementById('dossier-'+el.closest('.hud__p').dataset.s)?.querySelector('.dossier__h h3'):null;
      const setAr=v=>{el.textContent=v;ar.value=v;if(related)related.textContent=v;};
      const setEn=v=>{el.dataset.en=encodeText(v);en.value=v;if(related)related.dataset.en=encodeText(v);};
      ar.value=el.textContent;const tmp=document.createElement('span');tmp.innerHTML=en.value;en.value=tmp.textContent;
      ar.oninput=()=>{setAr(ar.value);touch();pair({key,value:ar.value,set:setEn,feedback:v=>msg.textContent=v,done:()=>edit()});};
      en.oninput=()=>{manual(key);setEn(en.value);msg.textContent='تمت المراجعة اليدوية';edit();};
    }
    function upload(p,row,f){ const t=uploadImage(p,row,f); mediaTasks.add(t); t.finally(()=>mediaTasks.delete(t)).catch(()=>{}); return t; }
    async function uploadImage(p,row,f){
      const path='img/shots/'+row[0]+'.webp';
      const next=await encodeImage(f,path,1600);const old=changes[path];if(old?.preview)URL.revokeObjectURL(old.preview);
      changes[path]=next;if(!S.tree.includes(path))S.tree.push(path);refresh();reload();
    }
    function capture(p,row,url){ const t=captureImage(p,row,url); mediaTasks.add(t); t.finally(()=>mediaTasks.delete(t)).catch(()=>{}); return t; }
    async function captureImage(p,row,url){
      const u=safeUrl(url);if(!u)throw Error('أدخل رابط HTTPS صحيحًا للأخذ منه');
      const r=await api('capture',{url:u,device:row[1]==='phone'?'phone':'desk'});
      const raw=Uint8Array.from(atob(r.b64),c=>c.charCodeAt(0));
      await upload(p,row,new File([raw],'capture.jpg',{type:'image/jpeg'}));
    }
    for(const p of panels()){
      const k=p.dataset.s, list=shots(p), info=shotInfo(p); const t=$('.hud__t',p);
      const card=h('<details class="grp"><summary></summary><div class="card"></div></details>');
      $('summary',card).textContent=t.textContent+(p.dataset.hidden==='true'?' · مخفي':'');const c=$('.card',card);root.append(card);
      const row=h('<div class="row"><button class="btn sm" data-a="up">↑ تقديم</button><button class="btn sm" data-a="down">↓ تأخير</button><button class="btn sm" data-a="hide"></button><button class="btn sm" data-a="content">كامل النصوص</button></div>');
      $('[data-a=hide]',row).textContent=p.dataset.hidden==='true'?'إظهار':'إخفاء';
      row.onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;const all=panels(),i=all.indexOf(p);
        if(a==='up'&&i>0)all[i-1].before(p);
        if(a==='down'&&i<all.length-1)all[i+1].after(p);
        if(a==='hide')p.dataset.hidden=p.dataset.hidden==='true'?'false':'true';
        if(a==='content'){collect();go('content');return;}mutate();
      };c.append(row);
      textPair(c,'الاسم',t);textPair(c,'التصنيف',$('.hud__n span',p));textPair(c,'الوصف',$('.hud__copy',p));
      for(const d of $$('.hud__facts dl, .hud__facts',p)) for(const item of $$('dd',d)) textPair(c,$('dt',item.parentElement)?.textContent||'تفاصيل',item);
      const dossier=doc.getElementById('dossier-'+k), study=dossier?.querySelector('.study');
      if(study){
        const box=h('<details class="grp"><summary>دراسة المشروع</summary><div class="card"></div></details>'); c.append(box);const body=$('.card',box);
        for(const section of $$(':scope > section',study)){
          const sec=h('<div class="card"></div>');body.append(sec);
          textPair(sec,'عنوان الفقرة',$('h4',section));for(const v of $$('p',section))textPair(sec,'النص',v);
          const buttons=h('<div class="row"><button class="btn sm" data-a="up">↑ تقديم</button><button class="btn sm" data-a="down">↓ تأخير</button><button class="btn sm bad" data-a="remove">حذف الفقرة</button></div>');sec.append(buttons);
          buttons.onclick=e=>{const action=e.target.closest('[data-a]')?.dataset.a;if(action==='up'&&section.previousElementSibling)section.previousElementSibling.before(section);if(action==='down'&&section.nextElementSibling)section.nextElementSibling.after(section);if(action==='remove'){if(!confirm('حذف الفقرة من المسودة؟'))return;section.remove();}mutate();};
        }
        const add=h('<button class="btn" type="button">+ إضافة فقرة لدراسة المشروع</button>');body.append(add);add.onclick=()=>{const section=doc.createElement('section');section.innerHTML='<h4 data-en="New section">فقرة جديدة</h4><p data-en="Add details.">أضف التفاصيل.</p>';study.append(section);mutate();};
      }
      let live=$('.hud__acts a[href]',p)||$('.hud__acts a',p);
      const urlInput=field(c,'رابط المشروع المنشور (HTTPS)',p.dataset.live||live?.getAttribute('href')||({hom:'https://housing-field-ops-demo.vercel.app',pjp:'https://pilgrim-journey-portal-demo.vercel.app'}[k]||''),(v,input)=>{
        const u=safeUrl(v);if(v.trim()&&!u){input.setCustomValidity('HTTPS فقط');return;}input.setCustomValidity('');
        p.dataset.live=u;if(!live&&u){live=doc.createElement('a');live.className='act';live.target='_blank';live.rel='noopener noreferrer';live.dataset.en='Visit website';live.textContent='زيارة الموقع';$('.hud__acts',p).append(live);}if(live){if(u)live.href=u;else live.removeAttribute('href');}collect();touch();reload();
      },{ltr:true});
      const theme=h('<div class="row"><label>لون المشروع <input type="color"></label><label>الخلفية <input type="color"></label></div>');c.append(theme);
      const colors=$$('input',theme);['--cac','--cbg'].forEach((prop,i)=>{colors[i].value=p.style.getPropertyValue(prop)||'#000000';colors[i].oninput=()=>{p.style.setProperty(prop,colors[i].value);touch();reload();};});
      const media=h('<div style="margin-top:15px"><h4>شاشات المشروع</h4><p class="mute">ارفع صورة أو حدّد رابط الشاشة الفعلية. الالتقاط يحتاج تفعيل خدمة Browserless في إعدادات الخادم.</p></div>');c.append(media);
      list.forEach((r,i)=>{
        const mediaCard=h('<div class="card" style="margin:10px 0"><img style="width:100%;max-height:175px;object-fit:contain;border-radius:8px" alt=""><div class="row"><label class="btn sm">رفع صورة<input type="file" accept="image/*" class="hide"></label><button class="btn sm" data-a="cap">التقاط من الرابط</button><button class="btn sm" data-a="up">↑</button><button class="btn sm" data-a="down">↓</button><button class="btn sm bad" data-a="remove">إزالة</button></div></div>');
        const img=$('img',mediaCard);img.src=fileUrl('img/shots/'+r[0]+'.webp');img.alt='صورة العرض '+(i+1);media.append(mediaCard);
        const device=h('<label class="row">شكل الشاشة <select><option value="desk">كمبيوتر</option><option value="phone">جوال</option><option value="crop">لقطة عريضة</option></select></label>');mediaCard.append(device);
        $('select',device).value=r[1];$('select',device).onchange=e=>{r[1]=e.target.value;putShots(p,list);mutate();};
        let url=info[r[0]]?.url||'';const u=field(mediaCard,'رابط الشاشة',url,(v,input)=>{const valid=safeUrl(v);input.setCustomValidity(v.trim()&&!valid?'HTTPS فقط':'');if(v.trim()&&!valid)return;info[r[0]]={...info[r[0]],url:valid};p.dataset.shotInfo=JSON.stringify(info);touch();},{ltr:true});
        $('input[type=file]',mediaCard).onchange=async e=>{try{if(!e.target.files[0])return;await upload(p,r,e.target.files[0]);img.src=fileUrl('img/shots/'+r[0]+'.webp');toast('تم تحديث صورة المسودة');}catch(e){toast(e.message,'bad');}};
        mediaCard.onclick=async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
          if(a==='cap'){b.disabled=true;try{await capture(p,r,u.value||urlInput.value);img.src=fileUrl('img/shots/'+r[0]+'.webp');toast('تم التقاط الصورة');}catch(e){toast(e.message,'bad');}finally{b.disabled=false;}return;}
          if(a==='up'&&i>0)[list[i-1],list[i]]=[list[i],list[i-1]];
          if(a==='down'&&i<list.length-1)[list[i+1],list[i]]=[list[i],list[i+1]];
          if(a==='remove'){if(!confirm('إزالة هذه الصورة من عرض المشروع؟ تبقى النسخة السابقة محفوظة.'))return;list.splice(i,1);}
          putShots(p,list);mutate();
        };
      });
      const actions=h('<div class="row"><label class="btn">＋ إضافة صورة<input type="file" accept="image/*" class="hide"></label><button class="btn" type="button">تحديث الصور من روابطها</button></div>');
      actions.append(h('<button class="btn" type="button" data-addshot>+ التقاط صورة جديدة</button>'));
      media.append(actions);
      const auto=h('<label class="row mute"><input type="checkbox"> تحديث الصور المرتبطة تلقائيًا بعد النشر (يحتاج تفعيل المجدول)</label>');media.append(auto);
      $('input',auto).checked=p.dataset.autoShots==='true';$('input',auto).onchange=e=>{p.dataset.autoShots=String(e.target.checked);touch();};

      $('input',actions).onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(list.length>=6)return toast('حتى ست شاشات لكل مشروع','bad');const r=[slug(),'desk',0,0,0,0,0,0];await upload(p,r,f);list.push(r);putShots(p,list);mutate();}catch(e){toast(e.message,'bad');}};
      $('[data-addshot]',actions).onclick=async e=>{const b=e.currentTarget;if(list.length>=6)return toast('الحد ست صور لكل مشروع','bad');const url=prompt('رابط الصفحة العامة',urlInput.value);if(!url)return;b.disabled=true;try{const r=[slug(),'desk',0,0,0,0,0,0];await capture(p,r,url);list.push(r);info[r[0]]={url:safeUrl(url)};p.dataset.shotInfo=JSON.stringify(info);putShots(p,list);mutate();}catch(e){toast(e.message,'bad');}finally{b.disabled=false;}};
      $('button:not([data-addshot])',actions).onclick=async e=>{const b=e.currentTarget;b.disabled=true;let count=0;try{for(const r of list){const u=info[r[0]]?.url||urlInput.value;if(u){await capture(p,r,u);count++;}}toast(count?'تم تحديث '+count+' صورة':'لم تحدّد روابط للشاشات',count?'ok':'bad');go('projects');}catch(e){toast(e.message,'bad');}finally{b.disabled=false;}};

    }
  }
  window.CMSTools={addProject,renumberProjects,projectManager,translate,pair,manual,finish,keyFor,DEFAULT_SHOTS,safeUrl,init,configure,capturePlan};
})();
