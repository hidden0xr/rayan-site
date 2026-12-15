/* UI around the world: case files, opening an app live, and the search over every screen. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const P = window.PROJECTS || {}, S = () => window.STAGES || {};
  const en = () => document.documentElement.lang === 'en';
  const accent = k => { const p = $(`.hud__p[data-s="${k}"]`); return p ? getComputedStyle(p).getPropertyValue('--cac') : '#fff'; };

  // open one screen of a project, live, in full screen
  let back = null;
  window.openApp = (k, vi = 0, si = 0) => { const st = S()[k]; if (!st) return; back = document.activeElement; st.show(vi, si); st.full(true); };
  // leaving full screen: give focus back without letting the page jump to the hidden stage
  document.addEventListener('full', e => {
    if (e.detail) return;
    const a = document.activeElement; if (a && a.closest('.vault')) a.blur();
    if (back && back.isConnected && !back.closest('.vault')) back.focus({ preventScroll: true }); back = null;
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-study],[data-open],[data-close]'); if (!b) return;
    if (b.dataset.study) { const d = $('#dossier-' + b.dataset.study); d.showModal(); d.scrollTop = 0; return; }
    if (b.dataset.open) return openApp(b.dataset.open);
    if (b.hasAttribute('data-close')) b.closest('dialog').close();
  });
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  /* ---------- search over every screen ---------- */
  const dlg = $('#cmdk'), q = $('#cmdkQ'), ol = $('#cmdkL');
  const items = [];
  Object.entries(P).forEach(([k, p]) => p.views.forEach((v, vi) => v.s.forEach((s, si) => items.push({ k, vi, si, p, v, s }))));
  const norm = t => t.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  let res = [], sel = 0;
  const render = () => {
    const t = norm(q.value.trim());
    res = items.filter(it => !t || norm([it.p.ar, it.p.en, it.v.ar, it.v.en, it.s[1], it.s[2]].join(' ')).includes(t)).slice(0, 60);
    sel = Math.min(sel, Math.max(0, res.length - 1));
    ol.innerHTML = res.length ? res.map((it, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}" style="--cac:${accent(it.k)}"><b>${en() ? it.s[2] : it.s[1]}</b><span>${en() ? it.p.en : it.p.ar} · ${en() ? it.v.en : it.v.ar}${it.v.dev === 'phone' ? (en() ? ' · phone' : ' · جوال') : ''}</span></li>`).join('')
      : `<li class="cmdk__none">${en() ? 'No screen matches. Try “bus”, “sign” or “map”.' : 'ما فيه شاشة بهالاسم. جرّب «باص» أو «توقيع» أو «خريطة».'}</li>`;
    const cur = ol.querySelector('[aria-selected=true]'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  };
  const go = it => { dlg.close(); dispatchEvent(new CustomEvent('world:goto', { detail: it.k })); openApp(it.k, it.vi, it.si); };
  const openK = () => { q.value = ''; sel = 0; render(); dlg.showModal(); q.focus(); };
  $('#cmdkBtn').addEventListener('click', openK);
  addEventListener('keydown', e => {
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); dlg.open ? dlg.close() : openK(); return; }
    if (e.key === '/' && !dlg.open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('has-full')) { e.preventDefault(); openK(); }
  });
  q.addEventListener('input', () => { sel = 0; render(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(res.length - 1, sel + 1); render(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    if (e.key === 'Enter' && res[sel]) { e.preventDefault(); go(res[sel]); }
  });
  ol.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) go(res[+li.dataset.i]); });
  const ph = q.getAttribute('placeholder');
  addEventListener('langchange', () => { q.setAttribute('placeholder', en() ? q.dataset.enPh : ph); if (dlg.open) render(); });
  if (en()) q.setAttribute('placeholder', q.dataset.enPh);
})();

/* v21: buttons that fly the world to a station (data-goto="hom"). */
document.addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (b) dispatchEvent(new CustomEvent('world:goto', { detail: b.dataset.goto })); });

/* v21: a link made for one company: /?for=<slug>. The list lives in <script id="for-data"> and is edited in the studio
   (/admin, «روابط الشركات»). The page greets that team by name, shows Rayan's note to them and offers the project
   that fits them best. Name only, never a logo. An unknown slug changes nothing. */
(() => {
  const box = document.getElementById('for'); if (!box) return;
  const slug = (new URLSearchParams(location.search).get('for') || '').trim().toLowerCase(); if (!slug) return;
  let list = []; try { list = JSON.parse(document.getElementById('for-data').textContent || '[]'); } catch (e) {}
  const f = list.find(x => x && String(x.slug).toLowerCase() === slug); if (!f) return;
  const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m);
  const en = () => document.documentElement.lang === 'en';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const render = () => {
    const E = en(), name = (E && f.name_en) || f.name || '', note = (E && f.note_en) || f.note || '';
    box.textContent = '';
    box.appendChild(el('p', 'for__hi mono', E ? `For the ${name} team` : `لفريق ${name}`));
    if (note) box.appendChild(el('p', 'for__note', note));
    const pr = f.project && document.querySelector(`.hud__p[data-s="${CSS.escape(f.project)}"] .hud__t`);
    if (pr) { const b = el('button', 'act act--main', (E ? 'Start with ' : 'ابدأ من ') + pr.textContent.trim()); b.type = 'button'; b.dataset.goto = f.project; box.appendChild(b); }
    document.title = (E ? `${name} · ` : `لفريق ${name} · `) + (document.title.includes(' · ') ? document.title.split(' · ').pop() : document.title.split(/[:：]/)[0].trim());
  };
  box.hidden = false; document.documentElement.classList.add('is-for');
  render(); addEventListener('langchange', () => setTimeout(render));
})();

/* v21: certificates open in a viewer inside the page (they used to open a new tab and take the visitor away).
   A native <dialog>: Esc and the backdrop close it, focus returns to the card, arrows step through the set. */
(() => {
  const links = [...document.querySelectorAll('.certs a, .cert-open')]; if (!links.length) return;
  const en = () => document.documentElement.lang === 'en';
  const d = document.createElement('dialog'); d.className = 'lb'; d.setAttribute('aria-labelledby', 'lbT');
  d.innerHTML = '<figure class="lb__fig"><img alt=""><figcaption><b id="lbT"></b><span></span></figcaption></figure>'
    + '<button type="button" class="lb__x" data-close></button><button type="button" class="lb__nav lb__prev"></button><button type="button" class="lb__nav lb__next"></button><p class="lb__n mono" dir="ltr"></p>';
  document.body.appendChild(d);
  const img = d.querySelector('img'), t = d.querySelector('#lbT'), sub = d.querySelector('figcaption span'), n = d.querySelector('.lb__n');
  const prev = d.querySelector('.lb__prev'), next = d.querySelector('.lb__next'), x = d.querySelector('.lb__x');
  let cur = 0;
  const show = i => {
    cur = (i + links.length) % links.length; const a = links[cur], li = a.closest('li'), im = a.querySelector('img');
    img.src = a.getAttribute('href'); img.alt = im ? im.alt : '';
    t.textContent = li ? li.querySelector('b').textContent : ''; sub.textContent = li ? [...li.querySelectorAll('span,time')].map(e => e.textContent).join(' · ') : '';
    n.textContent = `${cur + 1} / ${links.length}`;
  };
  const label = () => {
    x.textContent = en() ? 'Close ✕' : 'إغلاق ✕';
    prev.setAttribute('aria-label', en() ? 'Previous certificate' : 'الشهادة السابقة'); next.setAttribute('aria-label', en() ? 'Next certificate' : 'الشهادة التالية');
    prev.textContent = en() ? '←' : '→'; next.textContent = en() ? '→' : '←';
  };
  label(); addEventListener('langchange', label);
  links.forEach((a, i) => a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); show(i); d.showModal(); x.focus(); }));
  prev.addEventListener('click', () => show(cur - 1)); next.addEventListener('click', () => show(cur + 1));
  d.addEventListener('keydown', e => {
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'ArrowLeft') show(cur + (rtl ? 1 : -1)); else if (e.key === 'ArrowRight') show(cur + (rtl ? -1 : 1));
  });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { const a = links[cur]; if (a) a.focus({ preventScroll: true }); });
  // a swipe on a phone steps through the set
  let sx = null; d.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  d.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) show(cur + ((dx < 0) !== (document.documentElement.dir === 'rtl') ? 1 : -1)); });
})();
