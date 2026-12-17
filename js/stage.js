/* Stage: real screens of each project inside a device frame.
   HOM and PJP = snapshots captured from the running apps (synthetic data).
   Complaints = the real Vite build in mock mode. EcoTwin, Raqeeb = rebuilt from the deck / prototype notes.
   Exposes window.STAGES[proj] = { show(view, screen), next(), tour(on), full(on), config } for theatre.js. */
(() => {
  const P = window.PROJECTS = {
    hom: { ar: 'وِفادة', en: 'Wifada', live: 'https://housing-field-ops-demo.vercel.app', views: [
      { k: 'admin', ar: 'الإدارة', en: 'Admin', dev: 'desk', base: 'demos/hom/admin/', s: [
        ['dashboard', 'لوحة التحكم', 'Dashboard'], ['screen', 'شاشة المركز', 'Center screen'], ['admin-hotels', 'الفنادق', 'Hotels'],
        ['admin-assignments', 'التوزيع اليومي', 'Daily roster'], ['route-planner', 'مسار اليوم', 'Route plan'], ['templates', 'النماذج', 'Templates'],
        ['inspections-sample-inspection-0', 'محضر كشف', 'Inspection record'], ['dashboard-daily-report', 'التقرير اليومي', 'Daily report'],
        ['transport-trips', 'الرحلات', 'Trips'], ['transport-live', 'التتبع المباشر', 'Live tracking'], ['transport-buses', 'الباصات', 'Buses'],
        ['transport-camps', 'المخيمات', 'Camps'], ['comms', 'اللاسلكي والدردشة', 'Radio and chat'], ['admin-users', 'المستخدمون', 'Users'], ['admin-settings', 'الإعدادات', 'Settings']] },
      { k: 'field', ar: 'المفتش', en: 'Inspector', dev: 'phone', base: 'demos/hom/field/', s: [
        ['employee', 'مساكني اليوم', 'My housings today'], ['inspections-new-hotelId-sample-jeem', 'كشف جديد وتوقيع', 'New inspection and signature'],
        ['inspections-sample-inspection-1', 'محضر سابق', 'Past record'], ['comms', 'التواصل', 'Comms']] },
      { k: 'guide', ar: 'مرشد الحافلة', en: 'Bus guide', dev: 'phone', base: 'demos/hom/guide/', s: [
        ['transport-guide', 'رحلتي', 'My trips'], ['comms', 'التواصل', 'Comms']] }] },
    pjp: { ar: 'مسار الضيف', en: 'Guest Journey', live: 'https://pilgrim-journey-portal-demo.vercel.app', views: [
      { k: 'pilgrim', ar: 'الحاج', en: 'Pilgrim', dev: 'phone', base: 'demos/pjp/pilgrim/', s: [
        ['portal', 'بوابتي', 'My portal'], ['portal-arrival', 'الاستقبال والخدمة', 'Arrival'], ['portal-documents', 'مستنداتي', 'Documents'],
        ['portal-timeline', 'سجل الرحلة', 'Timeline'], ['portal-report', 'طلب مساعدة', 'Help request'], ['portal-family', 'العائلة', 'Family'],
        ['portal-nusuk', 'نسك', 'Nusuk'], ['journey', 'الرحلة', 'Journey'], ['guide', 'دليل الحج', 'Hajj guide'], ['support', 'المساعدة', 'Support'], ['account', 'الحساب', 'Account']] },
      { k: 'operator', ar: 'فريق التشغيل', en: 'Operations team', dev: 'desk', base: 'demos/pjp/operator/', s: [
        ['operator-dashboard', 'قيادة الشركة', 'Company view'], ['operator-pilgrims', 'الحجاج', 'Pilgrims'], ['operator-complaints', 'البلاغات', 'Reports'],
        ['operator-live', 'مركز التواصل', 'Contact center'], ['operator-operations', 'القدوم والمغادرة', 'Arrivals and departures'],
        ['operator-field-operations', 'غرفة العمليات', 'Field ops room'], ['operator-analytics', 'التحليلات', 'Analytics']] }] },
    cmp: { ar: 'تحليلات الشكاوى', en: 'Complaints', views: [{ k: 'app', ar: 'اللوحة', en: 'Dashboard', dev: 'desk', base: 'demos/complaints/', s: [['index', 'لوحة الشكاوى كاملة', 'Complaints dashboard']] }] },
    raqeeb: { ar: 'رقيب 4.0', en: 'Raqeeb 4.0', views: [{ k: 'app', ar: 'لوحة المراقبة', en: 'Monitoring', dev: 'desk', base: 'demos/raqeeb/', s: [['index', 'البث المباشر والتنبيهات', 'Live feed and alerts']] }] },
    eco: { ar: 'EcoTwin', en: 'EcoTwin', views: [{ k: 'app', ar: 'التطبيق', en: 'App', dev: 'desk', base: 'demos/ecotwin/', s: [
      ['index#dash', 'لوحة المعلومات · خريطة الرياض', 'Dashboard · Riyadh map'], ['index#sim', 'المحاكاة · دراسة الجدوى', 'Simulation · investment case'], ['index#ana', 'التحليلات', 'Analytics'],
      ['index#rep', 'التقارير', 'Reports'], ['index#set', 'الإعدادات · ثوابت المحرك', 'Settings · engine constants']] }] }
  };

  // The versioned CMS document is the catalog. Existing demos retain their original screen routes.
  const order = [], shots = {};
  const escLabel = value => { const e = document.createElement('span'); e.innerHTML = value || ''; const t = document.createElement('span'); t.textContent = e.textContent; return t.innerHTML; };
  const validURL = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  document.querySelectorAll('.hud__p--proj').forEach(panel => {
    const k = panel.dataset.s;
    if (!/^[a-z][a-z0-9-]{0,50}$/.test(k) || order.includes(k)) { panel.remove(); return; }
    if (panel.dataset.hidden === 'true') {
      panel.remove(); document.getElementById('dossier-' + k)?.remove();
      document.querySelectorAll('.stage[data-proj="' + k + '"]').forEach(x => (x.closest('.ch__stage') || x).remove()); return;
    }
    const label = panel.querySelector('.hud__t');
    if (!label) return;
    const ar = escLabel(label.dataset.ar || label.innerHTML), en = escLabel(label.dataset.en || label.innerHTML);
    if (!Object.hasOwn(P,k)) P[k] = {external: true, views: [{k:'project', ar:'المشروع', en:'Project', dev:'phone', base:'', s:[['index','عرض المشروع','View project']]}]};
    P[k].ar = ar; P[k].en = en;
    if (panel.hasAttribute('data-live')) P[k].live = validURL(panel.dataset.live);
    if (P[k].external && !P[k].live) panel.querySelector('.hud__acts > a')?.remove();
    if (panel.hasAttribute('data-shots') || P[k].external) {
      let list = []; try { list = JSON.parse(panel.dataset.shots || '[]'); } catch {}
      shots[k] = Array.isArray(list) ? list.slice(0,6).filter(r => Array.isArray(r) && /^[a-z0-9_-]{1,80}$/.test(r[0]) && ['desk','phone','crop'].includes(r[1]) && r.slice(2,8).length === 6 && r.slice(2,8).every(n=>Number.isFinite(n) && Math.abs(n)<=10000)) : [];
    }
    order.push(k);
  });
  for (const k of Object.keys(P)) if (!order.includes(k)) delete P[k];
  window.PROJECTS = Object.fromEntries(order.map(k => [k,P[k]]));
  window.PROJECT_ORDER = order; window.PROJECT_SHOTS = shots;
  document.querySelectorAll('[data-goto]').forEach(el => {
    const k = el.dataset.goto;
    if (!['intro','f0','end'].includes(k) && !order.includes(k)) el.dataset.goto = order[0] || 'end';
  });
  const en = () => document.documentElement.lang === 'en';
  const W = { desk: [1440, 900], phone: [390, 844] };
  const TOUR_MS = 4200;
  window.STAGES = {};

  const make = st => {
    const key = st.dataset.proj, cfg = P[key]; if (!cfg) return;
    const host = st.closest('.ch__stage') || st, inVault = !!st.closest('.vault');
    let vi = 0, view = cfg.views[0], idx = 0, loaded = false, timer = 0, touring = false, full = false;
    const L = (ar, en) => document.documentElement.lang === 'en' ? en : ar;
    st.innerHTML = `
      ${cfg.views.length > 1 ? `<div class="stage__views" role="tablist"></div>` : ''}
      <div class="stage__dev"><div class="dev"><div class="dev__bar"><i></i><i></i><i></i><span class="dev__url" dir="ltr"></span><a class="dev__open" target="_blank" rel="noopener" aria-label="${L('افتح في تبويب جديد', 'Open in a new tab')}" data-en-label="Open in a new tab">↗</a><button class="dev__x" type="button" aria-label="${L('إغلاق ملء الشاشة', 'Close full screen')}" data-en-label="Close full screen"><span class="dev__xl">${L('إغلاق', 'Close')}</span><b aria-hidden="true">✕</b><kbd>Esc</kbd></button></div><div class="dev__prog"><i></i></div><div class="dev__vp"><iframe loading="lazy" title=""></iframe><div class="dev__cover"><span></span></div></div></div></div>
      <nav class="stage__list" aria-label="${L('الشاشات', 'Screens')}" data-en-label="Screens"><ol></ol></nav>`;
    const tabs = st.querySelector('.stage__views'), list = st.querySelector('ol'), dev = st.querySelector('.dev'), vp = st.querySelector('.dev__vp'),
      fr = st.querySelector('iframe'), url = st.querySelector('.dev__url'), open = st.querySelector('.dev__open'), cover = st.querySelector('.dev__cover'),
      prog = st.querySelector('.dev__prog i'), devBox = st.querySelector('.stage__dev');
    const label = a => en() ? a[2] : a[1];
    const xBtn = st.querySelector('.dev__x'), bar = st.querySelector('.dev__bar');
    xBtn.addEventListener('click', () => setFull(false));

    function fit() {
      const [w, h] = W[view.dev];
      let tw, th;
      if (full) { // fit the viewport, leave room for bar and list
        const bar = dev.querySelector('.dev__bar').offsetHeight, chrome = 60 + 16 + (tabs ? tabs.offsetHeight + 18 : 0) + list.parentElement.offsetHeight + 12 + bar;
        const availW = innerWidth - 32 - (view.dev === 'phone' ? 24 : 0), availH = Math.max(160, innerHeight - chrome);
        const s = Math.min(availW / w, availH / h, view.dev === 'phone' ? 1.15 : 1);
        tw = w * s; th = h * s;
      } else {
        const box = devBox.clientWidth || 600;
        tw = view.dev === 'phone' ? Math.min(box - 28, 340) : box; th = h * tw / w;
      }
      fr.style.width = w + 'px'; fr.style.height = h + 'px'; fr.style.transform = `scale(${tw / w})`;
      vp.style.width = tw + 'px'; vp.style.height = th + 'px';
    }
    function draw() {
      const xl = st.querySelector('.dev__xl'); if (xl) xl.textContent = L('إغلاق', 'Close');
      if (tabs) tabs.innerHTML = cfg.views.map((v, i) => `<button role="tab" aria-selected="${i === vi}" data-v="${i}">${en() ? v.en : v.ar}<small>${v.dev === 'phone' ? (en() ? 'phone' : 'جوال') : (en() ? 'desktop' : 'شاشة')}</small></button>`).join('');
      list.innerHTML = view.s.map((s, i) => `<li><button aria-current="${i === idx}" data-i="${i}"><span class="mono">${String(i + 1).padStart(2, '0')}</span>${label(s)}</button></li>`).join('');
      dev.className = 'dev dev--' + view.dev; st.classList.toggle('stage--phone', view.dev === 'phone'); st.classList.toggle('stage--one', cfg.views.length === 1 && view.s.length < 2);
      const cur = list.querySelector('[aria-current=true]'); if (cur && !full && !inVault) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function load(i) {
      loaded = true; idx = i; const s = view.s[i]; const [file, hash] = s[0].split('#');
      const src = view.base + file + '.html' + (hash ? '#' + hash : '');
      cover.classList.add('on'); cover.firstChild.textContent = label(s);
      if (hash && fr.dataset.file === view.base + file) { try { fr.contentWindow.location.hash = hash; } catch (e) { fr.src = src; } cover.classList.remove('on'); }
      else { fr.dataset.file = view.base + file; fr.src = src; }
      fr.title = label(s); open.href = cfg.live || src;
      url.textContent = cfg.live ? cfg.live.replace('https://', '') : (st.dataset.url || '');
      draw(); fit();
      if (touring) arm();
    }
    function show(v, i) { if (v !== vi) { vi = v; view = cfg.views[v]; } load(i || 0); }
    function next() {
      if (idx < view.s.length - 1) return show(vi, idx + 1);
      if (cfg.views.length > 1) return show((vi + 1) % cfg.views.length, 0);
      return show(vi, 0);
    }
    function arm() {
      clearTimeout(timer); prog.style.transition = 'none'; prog.style.transform = 'scaleX(0)';
      requestAnimationFrame(() => requestAnimationFrame(() => { prog.style.transition = `transform ${TOUR_MS}ms linear`; prog.style.transform = 'scaleX(1)'; }));
      timer = setTimeout(next, TOUR_MS);
    }
    function tour(on) {
      touring = on; st.classList.toggle('is-touring', on); clearTimeout(timer);
      if (on) { if (!loaded) load(0); arm(); } else { prog.style.transition = 'none'; prog.style.transform = 'scaleX(0)'; }
      host.dispatchEvent(new CustomEvent('tour', { bubbles: true, detail: on }));
    }
    function setFull(on) {
      full = on; host.classList.toggle('is-full', on); document.documentElement.classList.toggle('has-full', on);
      if (on) host.appendChild(xBtn); else bar.appendChild(xBtn); // in full screen the close button sits in the overlay's header, not in the device bar
      if (on && !loaded) load(0);
      fit(); draw();
      if (on) xBtn.focus({ preventScroll: true });
      host.dispatchEvent(new CustomEvent('full', { bubbles: true, detail: on }));
    }
    fr.addEventListener('load', () => cover.classList.remove('on'));
    st.addEventListener('click', e => {
      if (e.target.closest('.dev__x')) return setFull(false);
      const t = e.target.closest('button[data-i],button[data-v]'); if (!t) return;
      if (touring) tour(false);
      if (t.dataset.v != null) show(+t.dataset.v, 0); else show(vi, +t.dataset.i);
    });
    addEventListener('keydown', e => { if (full && e.key === 'Escape') setFull(false); });
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting) && !loaded) { load(0); io.disconnect(); } }, { rootMargin: '700px' });
    if (!st.closest('.vault')) io.observe(st); draw(); fit();
    new ResizeObserver(() => fit()).observe(devBox);
    addEventListener('resize', fit);
    addEventListener('message', e => {
      if (e.source !== fr.contentWindow || !e.data || e.data.demo !== 'screen') return;
      if (e.data.path && cfg.live) { url.textContent = cfg.live.replace('https://', '') + e.data.path; open.href = cfg.live + e.data.path; }
      const j = view.s.findIndex(x => x[0].split('#')[0] === e.data.file && !x[0].includes('#')); if (j >= 0 && j !== idx) { idx = j; draw(); }
    });
    addEventListener('langchange', draw);
    window.STAGES[key] = { show, next, tour, full: setFull, get touring() { return touring; }, get isFull() { return full; }, config: cfg, dev };
  };
  // v23: a stage in the vault is invisible until its app is opened, so it is built on first use, or when the browser
  // is idle after the page has loaded (one per idle slot), instead of all five while the page is still loading
  const later = [];
  document.querySelectorAll('.stage[data-proj]').forEach(st => {
    const key = st.dataset.proj; if (!P[key]) return;
    if (!st.closest('.vault')) return make(st);
    let built = false;
    const build = () => { if (!built) { built = true; delete window.STAGES[key]; make(st); } return window.STAGES[key]; };
    Object.defineProperty(window.STAGES, key, { get: build, configurable: true, enumerable: true });
    later.push(build);
  });
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  const step = () => { if (document.documentElement.classList.contains('lite')) return; const f = later.shift(); if (f) { f(); idle(step, { timeout: 4000 }); } }; // light mode: built only when opened
  if (document.readyState === 'complete') idle(step, { timeout: 4000 }); else addEventListener('load', () => idle(step, { timeout: 4000 }));
})();
