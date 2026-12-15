/* v24 · the ledger. Plain DOM, no libraries. Everything here is optional: with JS off, every claim still opens
   (native <details>), every link works, and the page reads in Arabic. */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isEn = () => html.lang === 'en';
const T = (ar, en) => isEn() ? en : ar;
const fmt = n => Math.round(n).toLocaleString('en-US');

/* ---------- language: Arabic first; English from the EN button, ?lang=en, or the last choice ---------- */
const els = $$('[data-en]'), labs = $$('[data-en-label]'), alts = $$('[data-en-alt]'), titles = $$('[data-en-title]');
els.forEach(el => { el.dataset.ar = el.innerHTML; });
labs.forEach(el => { el.dataset.arLabel = el.getAttribute('aria-label') || ''; });
alts.forEach(el => { el.dataset.arAlt = el.alt; });
titles.forEach(el => { el.dataset.arTitle = el.title; });
const desc = $('meta[name=description]');
const META = { ar: [document.title, desc.content], en: [$('meta[name="x-title-en"]').content, $('meta[name="x-description-en"]').content] };
const langBtn = $('#langBtn');
const setLang = (l, save) => {
  const en = l === 'en';
  html.lang = l; html.dir = en ? 'ltr' : 'rtl';
  els.forEach(el => { el.innerHTML = en ? el.dataset.en : el.dataset.ar; });
  labs.forEach(el => el.setAttribute('aria-label', en ? el.dataset.enLabel : el.dataset.arLabel));
  alts.forEach(el => { el.alt = en ? el.dataset.enAlt : el.dataset.arAlt; });
  titles.forEach(el => { el.title = en ? el.dataset.enTitle : el.dataset.arTitle; });
  [document.title, desc.content] = META[l];
  langBtn.textContent = en ? 'ع' : 'EN'; langBtn.lang = en ? 'ar' : 'en';
  langBtn.setAttribute('aria-label', en ? 'اقرأ بالعربية' : 'Read in English');
  if (save) {
    try { localStorage.setItem('lang', l); } catch (e) {}
    const u = new URL(location.href); en ? u.searchParams.set('lang', 'en') : u.searchParams.delete('lang');
    try { history.replaceState(null, '', u); } catch (e) {}
  }
  dispatchEvent(new Event('langchange'));
};
langBtn.addEventListener('click', () => setLang(isEn() ? 'ar' : 'en', true));
if (html.classList.contains('pre-en')) setLang('en');
html.classList.remove('pre-en');

/* ---------- bar: a rule under it once the page moves ---------- */
const bar = $('.bar');
const onScroll = () => bar.classList.toggle('is-down', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------- claims: verified when opened; the count in the bar; deep links #c1…#c6 ---------- */
const claims = $$('details[data-claim]'), seenOut = $('#seen'), count = $('.bar__count');
const seen = new Set();
const here = id => location.pathname + location.search + '#' + id;
claims.forEach(d => d.addEventListener('toggle', () => {
  if (!d.open) return;
  if (!seen.has(d.id)) {
    seen.add(d.id); d.classList.add('seen', 'just'); setTimeout(() => d.classList.remove('just'), 600);
    seenOut.textContent = seen.size; count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump');
  }
  if (location.hash !== '#' + d.id) try { history.replaceState(null, '', here(d.id)); } catch (e) {}
}));
const go = (d, smooth) => { d.open = true; requestAnimationFrame(() => d.scrollIntoView({ behavior: smooth && !RM ? 'smooth' : 'auto', block: 'start' })); };
const openHash = () => { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d && d.matches('details[data-claim]')) go(d, false); };
addEventListener('hashchange', openHash); openHash();
document.addEventListener('click', e => { // in-page links to a claim open it
  const a = e.target.closest('a[href^="#c"]'); if (!a) return;
  const d = document.getElementById(a.getAttribute('href').slice(1));
  if (d && d.matches('details')) { e.preventDefault(); try { history.pushState(null, '', here(d.id)); } catch (x) {} go(d, true); }
});

/* ---------- 01 · the decision: the visitor calls it first, then the engine answers ---------- */
{
  const box = $('#decide'), out = $('.decide__out', box), you = $('.decide__you', box), verdict = $('#dVerdict');
  const r = { tar: $('#rTar'), sav: $('#rSav'), cost: $('#rCost') };
  const AREA = 10000, BASE = 1000000, YEARS = 5;
  let pick = null;
  const run = hit => {
    const tar = +r.tar.value, sav = +r.sav.value / 100, cpm = +r.cost.value;
    const saved = BASE * sav, year = saved * tar, cost = AREA * cpm, roi = (year * YEARS - cost) / cost * 100, pay = cost / year * 12;
    $('#dSaved').textContent = fmt(saved) + ' kWh';
    $('#dYear').textContent = fmt(year) + ' SAR';
    $('#dCost').textContent = fmt(cost) + ' SAR';
    $('#dRoi').textContent = (roi > 0 ? '+' : '') + roi.toFixed(0) + '%';
    $('#dPay').textContent = fmt(pay) + T(' شهر', ' mo');
    $('#oTar').textContent = tar.toFixed(2) + ' SAR'; $('#oSav').textContent = Math.round(sav * 100) + '%'; $('#oCost').textContent = cpm + ' SAR';
    const ok = roi >= 0, was = verdict.className.replace(' hit', '');
    verdict.className = 'stamp ' + (ok ? 'yes' : 'no');
    verdict.textContent = ok ? T('الجواب: نعم. تسدّد خلال 5 سنين.', 'Answer: yes. It pays back within 5 years.')
                             : T('الجواب: لا. ما تسدّد خلال 5 سنين.', 'Answer: no. It does not pay back within 5 years.');
    if (hit || was !== verdict.className) { void verdict.offsetWidth; verdict.classList.add('hit'); }
    if (pick) {
      const agree = (pick === 'yes') === ok;
      you.textContent = (pick === 'yes' ? T('قرارك: رقِّ.', 'Your call: upgrade.') : T('قرارك: لا ترقِّ.', "Your call: don't."))
        + ' ' + (agree ? T('والأرقام معك.', 'The numbers agree.') : T('والأرقام تقول غير كذا:', 'The numbers say otherwise:'));
    }
  };
  $$('[data-pick]', box).forEach(b => b.addEventListener('click', () => { pick = b.dataset.pick; box.classList.add('done'); out.hidden = false; run(true); r.tar.focus({ preventScroll: true }); }));
  Object.values(r).forEach(i => i.addEventListener('input', () => run(false)));
  addEventListener('langchange', () => { if (pick) run(false); });
}

/* ---------- 03 · the check: the same three rules the report path applies ---------- */
{
  const btn = $('#vetRun'), items = $$('.vet__list li');
  const REASON = {
    think: [['رفض: فيه نص ', '<think>', ' قبل الـ JSON'], ['rejected: ', '<think>', ' text before the JSON']],
    json: [['رفض: الـ JSON ناقص وما ينقرأ'], ['rejected: the JSON does not parse']],
    key: [['رفض: المفتاح ', '"recommendation"', ' بدل ', '"recommendations"'], ['rejected: ', '"recommendation"', ' instead of ', '"recommendations"']],
    '': [['مقبول: التقرير يطلع'], ['accepted: the report goes out']]
  };
  const paint = (em, parts) => { em.textContent = ''; parts.forEach((t, i) => { if (i % 2) { const b = document.createElement('bdi'); b.dir = 'ltr'; b.textContent = t; em.append(b); } else em.append(t); }); };
  const SUM = ['ثلاثة من أربعة انرفضت. لكل رد مرفوض يُبنى التقرير من قالب ثابت بنفس الحقول، فما يطلع تقرير معطوب.', 'Three of four rejected. For each one, the report is built from a fixed template with the same fields, so no broken report goes out.'];
  const label = () => items.forEach(li => { if (li.className) paint(li.querySelector('em'), REASON[li.dataset.bad][isEn() ? 1 : 0]); });
  const outP = document.createElement('p'); outP.className = 'vet__out'; outP.setAttribute('aria-live', 'polite'); btn.after(outP);
  let done = false;
  btn.addEventListener('click', () => {
    if (done) { items.forEach(li => { li.className = ''; }); done = false; btn.textContent = T('شغّل الفحص', 'Run the check'); outP.textContent = ''; return; }
    btn.disabled = true;
    items.forEach((li, i) => setTimeout(() => { li.className = li.dataset.bad ? 'bad' : 'good'; label(); }, RM ? 0 : 280 * i));
    setTimeout(() => { done = true; btn.disabled = false; btn.textContent = T('أعد', 'Reset'); outP.textContent = SUM[isEn() ? 1 : 0]; }, RM ? 0 : 280 * items.length);
  });
  addEventListener('langchange', () => { label(); btn.textContent = done ? T('أعد', 'Reset') : T('شغّل الفحص', 'Run the check'); if (done) outP.textContent = SUM[isEn() ? 1 : 0]; });
}

/* ---------- demos: the real screens, loaded only when asked for ---------- */
const P = {
  hom: { ar: 'وِفادة', en: 'Wifada', live: 'https://housing-field-ops-demo.vercel.app', views: [
    { k: 'field', ar: 'المفتش', en: 'Inspector', dev: 'phone', base: 'demos/hom/field/', s: [['employee', 'مساكني اليوم', 'My housings today'], ['inspections-new-hotelId-sample-jeem', 'كشف جديد وتوقيع', 'New inspection and signature'], ['inspections-sample-inspection-1', 'محضر سابق', 'Past record'], ['comms', 'التواصل', 'Comms']] },
    { k: 'admin', ar: 'الإدارة', en: 'Admin', dev: 'desk', base: 'demos/hom/admin/', s: [['dashboard', 'لوحة التحكم', 'Dashboard'], ['screen', 'شاشة المركز', 'Center screen'], ['admin-hotels', 'الفنادق', 'Hotels'], ['admin-assignments', 'التوزيع اليومي', 'Daily roster'], ['route-planner', 'مسار اليوم', 'Route plan'], ['templates', 'النماذج', 'Templates'], ['inspections-sample-inspection-0', 'محضر كشف', 'Inspection record'], ['dashboard-daily-report', 'التقرير اليومي', 'Daily report'], ['transport-trips', 'الرحلات', 'Trips'], ['transport-live', 'التتبع المباشر', 'Live tracking'], ['transport-buses', 'الباصات', 'Buses'], ['transport-camps', 'المخيمات', 'Camps'], ['comms', 'اللاسلكي والدردشة', 'Radio and chat'], ['admin-users', 'المستخدمون', 'Users'], ['admin-settings', 'الإعدادات', 'Settings']] },
    { k: 'guide', ar: 'مرشد الحافلة', en: 'Bus guide', dev: 'phone', base: 'demos/hom/guide/', s: [['transport-guide', 'رحلتي', 'My trips'], ['comms', 'التواصل', 'Comms']] }] },
  pjp: { ar: 'مسار الضيف', en: 'Guest Journey', live: 'https://pilgrim-journey-portal-demo.vercel.app', views: [
    { k: 'pilgrim', ar: 'الحاج', en: 'Pilgrim', dev: 'phone', base: 'demos/pjp/pilgrim/', s: [['portal', 'بوابتي', 'My portal'], ['portal-arrival', 'الاستقبال والخدمة', 'Arrival'], ['portal-documents', 'مستنداتي', 'Documents'], ['portal-timeline', 'سجل الرحلة', 'Timeline'], ['portal-report', 'طلب مساعدة', 'Help request'], ['portal-family', 'العائلة', 'Family'], ['portal-nusuk', 'نسك', 'Nusuk'], ['journey', 'الرحلة', 'Journey'], ['guide', 'دليل الحج', 'Hajj guide'], ['support', 'المساعدة', 'Support'], ['account', 'الحساب', 'Account']] },
    { k: 'operator', ar: 'فريق التشغيل', en: 'Operations team', dev: 'desk', base: 'demos/pjp/operator/', s: [['operator-dashboard', 'قيادة الشركة', 'Company view'], ['operator-pilgrims', 'الحجاج', 'Pilgrims'], ['operator-complaints', 'البلاغات', 'Reports'], ['operator-live', 'مركز التواصل', 'Contact center'], ['operator-operations', 'القدوم والمغادرة', 'Arrivals and departures'], ['operator-field-operations', 'غرفة العمليات', 'Field ops room'], ['operator-analytics', 'التحليلات', 'Analytics']] }] },
  cmp: { ar: 'تحليلات الشكاوى', en: 'Complaints Analytics', views: [{ k: 'app', ar: 'اللوحة', en: 'Dashboard', dev: 'desk', base: 'demos/complaints/', s: [['index', 'لوحة الشكاوى', 'Complaints dashboard']] }] },
  raqeeb: { ar: 'رقيب 4.0', en: 'Raqeeb 4.0', views: [{ k: 'app', ar: 'لوحة المراقبة', en: 'Monitoring', dev: 'desk', base: 'demos/raqeeb/', s: [['index', 'البث المباشر والتنبيهات', 'Live feed and alerts']] }] },
  eco: { ar: 'EcoTwin', en: 'EcoTwin', views: [{ k: 'app', ar: 'التطبيق', en: 'App', dev: 'desk', base: 'demos/ecotwin/', s: [['index#sim', 'المحاكاة ودراسة الجدوى', 'Simulation and investment case'], ['index#dash', 'خريطة الرياض', 'Riyadh map'], ['index#ana', 'التحليلات', 'Analytics'], ['index#rep', 'التقارير', 'Reports'], ['index#set', 'ثوابت المحرك', 'Engine constants']] }] }
};
const SIZE = { desk: [1440, 900], phone: [390, 844] };
const dlg = $('#demo'), frame = $('#demoF'), dev = $('#demoDev'), sel = $('#demoS'), views = $('.demo__views'), live = $('#demoLive'), title = $('#demoT'), stage = $('.demo__stage');
let cur = null, vi = 0, opener = null;
const fit = () => {
  if (!cur) return;
  const v = cur.views[vi], [w, h] = SIZE[v.dev];
  const k = Math.min(1, (stage.clientWidth - 28) / w, (stage.clientHeight - 28) / h);
  dev.className = 'demo__dev ' + v.dev;
  Object.assign(dev.style, { width: w + 'px', height: h + 'px', transform: `scale(${k})`, margin: `${-(h - h * k) / 2}px ${-(w - w * k) / 2}px` });
};
const fillScreens = () => {
  const v = cur.views[vi];
  sel.innerHTML = v.s.map((s, i) => `<option value="${i}">${isEn() ? s[2] : s[1]}</option>`).join('');
  views.innerHTML = cur.views.length > 1 ? cur.views.map((x, i) => `<button type="button" aria-pressed="${i === vi}" data-v="${i}">${isEn() ? x.en : x.ar}</button>`).join('') : '';
};
const show = i => { const v = cur.views[vi]; frame.src = v.base + v.s[i][0].replace(/^([^#]+)/, '$1.html'); sel.value = i; };
const openDemo = (key, view, from) => {
  cur = P[key]; if (!cur) return; opener = from;
  vi = Math.max(0, cur.views.findIndex(v => v.k === view));
  title.textContent = isEn() ? cur.en : cur.ar;
  live.hidden = !cur.live; if (cur.live) live.href = cur.live;
  fillScreens(); dlg.showModal(); fit(); show(0);
};
views.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; vi = +b.dataset.v; fillScreens(); fit(); show(0); });
sel.addEventListener('change', () => show(+sel.value));
addEventListener('resize', fit);
dlg.addEventListener('close', () => { frame.src = 'about:blank'; cur = null; opener?.focus(); });
addEventListener('langchange', () => { if (cur && dlg.open) { title.textContent = isEn() ? cur.en : cur.ar; const i = sel.value; fillScreens(); sel.value = i; } });

/* ---------- certificates, and closing any dialog ---------- */
const viewer = $('#viewer'), vImg = $('#viewImg');
document.addEventListener('click', e => {
  const d = e.target.closest('[data-demo]'); if (d) { openDemo(d.dataset.demo, d.dataset.view, d); return; }
  const c = e.target.closest('[data-img]'); if (c) { opener = c; vImg.src = c.dataset.img; vImg.alt = (c.querySelector('b') || c.querySelector('span'))?.textContent || ''; viewer.showModal(); return; }
  const x = e.target.closest('[data-close]'); if (x) x.closest('dialog').close();
});
viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener('close', () => opener?.focus());
})();
