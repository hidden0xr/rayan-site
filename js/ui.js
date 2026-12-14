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
