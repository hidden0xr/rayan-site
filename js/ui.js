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
    if (b.dataset.study) {
      if (b.matches('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      const id = 'dossier-' + b.dataset.study;
      if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
      dispatchEvent(new Event("portfolio:case-change"));
      return;
    }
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

/* v22: the case files as full-screen case studies in each project's colours.
   Built from what is already on the page, so the studio keeps editing one source:
   hero = the project's kicker, summary and facts; then key numbers, before/after, the story, the screens, and what to do next.
   Dialogs scroll on their own: Lenis is stopped and the page is locked while any modal dialog is open. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const en = () => document.documentElement.lang === 'en';
  const FILE = p => (window.SITE_FILES || {})[p] || p;
  const P = window.PROJECTS || {};
  // screenshot, device (d desk, p phone, w wide crop), view index, screen index: the same screens the world shows
  const SH = {
    hom: [['wifada-dash', 'd', 0, 0], ['wifada-insp', 'p', 1, 1], ['wifada-screen', 'd', 0, 1], ['wifada-guide', 'p', 2, 0], ['wifada-forms', 'd', 0, 5]],
    pjp: [['pjp-op', 'd', 1, 0], ['pjp-portal', 'p', 0, 0], ['pjp-field', 'd', 1, 5], ['pjp-docs', 'p', 0, 2]],
    cmp: [['cmp-main', 'd', 0, 0], ['cmp-low', 'd', -1, -1]],
    raqeeb: [['raq-main', 'd', 0, 0], ['raq-low', 'w', -1, -1]],
    eco: [['eco-dash', 'd', 0, 0], ['eco-sim', 'd', 0, 1], ['eco-ana', 'd', 0, 2]]
  };
  const order = Object.keys(SH);
  const cap = (k, vi, si) => { const v = P[k] && P[k].views && P[k].views[vi], s = v && v.s[si]; return s ? (en() ? s[2] : s[1]) : ''; };
  const clones = [], live = [];
  const swap = () => { const E = en(); clones.forEach(c => { if (c.dataset.ar != null) c.innerHTML = E ? c.dataset.en : c.dataset.ar; }); live.forEach(f => f()); };
  const cl = el => { const c = el.cloneNode(true); [c, ...$$('[data-en]', c)].forEach(x => { if (x.hasAttribute && x.hasAttribute('data-en')) { if (x.dataset.ar == null) x.dataset.ar = x.innerHTML; clones.push(x); } }); return c; };
  const TT = el => T(el.dataset.ar != null ? el.dataset.ar : el.innerHTML, el.dataset.en || el.textContent);
  const T = (ar, en_) => { const s = document.createElement('span'); s.dataset.ar = ar; s.dataset.en = en_; s.innerHTML = en() ? en_ : ar; clones.push(s); return s; };

  const build = d => {
    if (d.dataset.built) return; d.dataset.built = 1;
    const k = d.id.replace('dossier-', ''), hp = $(`.hud__p[data-s="${k}"]`), study = $('.study', d), head = $('.dossier__h', d);
    if (!hp || !study) return;
    d.classList.add('cs'); d.setAttribute('style', hp.getAttribute('style') || '');
    // top bar: reading progress
    const bar = document.createElement('i'); bar.className = 'cs__prog'; bar.setAttribute('aria-hidden', 'true'); head.appendChild(bar);
    d.addEventListener('scroll', () => { const m = d.scrollHeight - d.clientHeight; bar.style.transform = `scaleX(${m > 0 ? d.scrollTop / m : 0})`; }, { passive: true });
    // hero
    const hero = document.createElement('div'); hero.className = 'cs__hero';
    const n = $('.hud__n', hp); if (n) { const kk = cl(n); kk.className = 'cs__kick mono'; hero.appendChild(kk); }
    const t = document.createElement('div'); t.className = 'cs__title'; t.setAttribute('aria-hidden', 'true'); t.appendChild(TT($('.hud__t', hp))); hero.appendChild(t);
    const c = $('.hud__copy', hp); if (c) { const cc = cl(c); cc.className = 'cs__lead'; hero.appendChild(cc); }
    const f = $('.hud__facts', hp); if (f) { const ff = cl(f); ff.className = 'cs__meta'; hero.appendChild(ff); }
    const sh = SH[k] || [];
    if (sh[0]) { const fig = document.createElement('figure'); fig.className = 'cs__shot cs__shot--hero'; fig.innerHTML = `<img src="${FILE(`img/shots/${sh[0][0]}.webp`)}" alt="" decoding="async">`; hero.appendChild(fig); live.push(() => { $('img', fig).alt = cap(k, sh[0][2], sh[0][3]); }); }
    head.after(hero);
    // every section gets a number, so the reader sees how long the story is
    let i = 0; $$(':scope > section', study).forEach(s => { if (s.classList.contains('ba') || s.classList.contains('study__honest')) return; const h = $('h4', s); if (h) h.setAttribute('data-i', String(++i).padStart(2, '0')); });
    // screens
    if (sh.length > 1) {
      const g = document.createElement('section'); g.className = 'cs__gal';
      const h = document.createElement('h4'); h.appendChild(T('الشاشات', 'Screens')); g.appendChild(h);
      const row = document.createElement('div'); row.className = 'cs__row'; row.tabIndex = 0; row.setAttribute('role', 'region'); g.appendChild(row);
      sh.slice(1).forEach(([img, dev, vi, si]) => {
        const fig = document.createElement('figure'); fig.className = 'cs__shot cs__shot--' + dev;
        fig.innerHTML = `<img src="${FILE(`img/shots/${img}.webp`)}" alt="" loading="lazy" decoding="async"><figcaption></figcaption>`;
        const set = () => { const t2 = cap(k, vi, si); $('img', fig).alt = t2; $('figcaption', fig).textContent = t2; fig.classList.toggle('no-cap', !t2); };
        set(); live.push(set); row.appendChild(fig);
      });
      live.push(() => row.setAttribute('aria-label', en() ? 'Screens' : 'الشاشات'));
      const hon = $('.study__honest', study); hon ? study.insertBefore(g, hon) : study.appendChild(g);
    }
    // what next: try it, or the next case
    const nx = order[(order.indexOf(k) + 1) % order.length], nd = $('#dossier-' + nx), nhp = $(`.hud__p[data-s="${nx}"]`);
    const end = document.createElement('div'); end.className = 'cs__end';
    const go = document.createElement('button'); go.type = 'button'; go.className = 'cs__btn cs__btn--main'; go.dataset.open = k; go.appendChild(T('ادخل التطبيق وجرّبه', 'Enter the app and try it')); end.appendChild(go);
    if (nd && nhp) {
      const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'cs__next'; nb.dataset.study = nx;
      const sm = document.createElement('small'); sm.appendChild(T('المشروع التالي', 'Next case')); nb.appendChild(sm);
      nb.appendChild(TT($('.hud__t', nhp))); nb.style.setProperty('--nac', getComputedStyle(nhp).getPropertyValue('--cac'));
      end.appendChild(nb);
    }
    study.after(end);
    swap();
  };
  // Build the case and assign its image URLs only when someone opens it.

  let navigatingCases = false;
  function openCaseFromUrl() {
    navigatingCases = true;
    const id = location.hash.slice(1);
    const target = /^dossier-(hom|pjp|cmp|raqeeb|eco)$/.test(id) ? document.getElementById(id) : null;
    $$('dialog.dossier[open]').forEach(dialog => { if (dialog !== target) dialog.close(); });
    if (target && !target.open) { build(target); target.showModal(); target.scrollTop = 0; }
    navigatingCases = false;
  }
  addEventListener('portfolio:case-change', openCaseFromUrl);
  addEventListener('popstate', openCaseFromUrl);
  addEventListener('hashchange', openCaseFromUrl);
  $$('dialog.dossier').forEach(dialog => dialog.addEventListener('close', () => {
    if (navigatingCases || dialog.open || location.hash !== '#' + dialog.id) return;
    const url = new URL(location.href);
    url.hash = 'project-' + dialog.id.slice(8);
    history.replaceState(null, '', url);
  }));
  openCaseFromUrl();

  addEventListener('langchange', swap);

  // one modal at a time: opening the next case closes this one; opening the app closes the case
  document.addEventListener('click', e => {
    const b = e.target.closest('.cs__btn[data-open]'); if (!b) return;
    const d = b.closest('dialog'); if (d && d.open) d.close();
  }, true);

  // lock the page behind any modal dialog, so the wheel and touch scroll the dialog only
  const lenis = () => window.__lenis;
  const sync = () => {
    const on = !!document.querySelector('dialog[open]');
    document.documentElement.classList.toggle('has-modal', on);
    const l = lenis(); if (l) on ? l.stop() : l.start();
  };
  new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  sync();
})();
