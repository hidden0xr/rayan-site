/* Runs inside a captured screen of a real app. The screen itself is the app's own markup and CSS;
   this file only makes the parts that needed a server behave sensibly in a static copy. */
(() => {
  const live = document.body.dataset.live || '';
  const css = document.createElement('style');
  css.textContent = `
  .demo-toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,20px);z-index:99999;max-width:min(92vw,420px);
    padding:11px 16px;border-radius:12px;background:rgba(10,15,28,.94);color:#eef1f4;font:500 13.5px/1.5 system-ui,sans-serif;
    box-shadow:0 12px 40px rgba(0,0,0,.35);opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,.7,.1,1);display:flex;gap:10px;align-items:center;direction:rtl}
  .demo-toast.on{opacity:1;transform:translate(-50%,0)}
  .demo-toast a{color:#ffae3b;text-decoration:underline;white-space:nowrap}
  canvas.demo-sig{touch-action:none;cursor:crosshair}
  html{scrollbar-width:thin}`;
  document.head.append(css);

  let tt;
  const toast = (msg, link) => {
    let t = document.querySelector('.demo-toast');
    if (!t) { t = document.createElement('div'); t.className = 'demo-toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.innerHTML = '';
    const s = document.createElement('span'); s.textContent = msg; t.append(s);
    if (link) { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'افتحها في النسخة الكاملة'; t.append(a); }
    requestAnimationFrame(() => t.classList.add('on'));
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200);
  };

  // tell the portfolio which screen is open, so it can show the path
  const say = () => { try { parent.postMessage({ demo: 'screen', title: document.title, path: (document.body.dataset.live ? new URL(document.body.dataset.live).pathname : ''), file: location.pathname.split('/').pop().replace(/\.html$/, '') }, '*'); } catch (e) {} };
  say();

  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (a) {
      if (a.hasAttribute('data-missing')) { e.preventDefault(); toast('هذه الشاشة تحتاج الخادم، موجودة في النسخة الكاملة.', (live ? new URL(live).origin : '') + a.getAttribute('data-missing')); return; }
      if (/^https?:/.test(a.getAttribute('href') || '')) { a.target = '_blank'; a.rel = 'noopener'; }
      return;
    }
    const btn = e.target.closest('button,[role=button]');
    if (!btn || btn.closest('label')) return;
    if (btn.matches('[aria-expanded]')) { const open = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', open); const id = btn.getAttribute('aria-controls'); const el = id && document.getElementById(id); if (el) el.hidden = !open; return; }
    const label = (btn.textContent || btn.getAttribute('aria-label') || '').trim();
    if (/مسح|clear/i.test(label)) { const c = btn.closest('section,div')?.parentElement?.querySelector('canvas'); if (c) { c.getContext('2d').clearRect(0, 0, c.width, c.height); } }
    e.preventDefault();
    btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.96)' }, { transform: 'scale(1)' }], { duration: 220 });
    toast(label ? '«' + label.slice(0, 40) + '» يحفظ في قاعدة البيانات، وهذي نسخة عرض ثابتة.' : 'هذا الإجراء يحتاج الخادم.', live);
  }, true);

  document.addEventListener('submit', e => { e.preventDefault(); toast('تم. في النسخة الكاملة يُحفظ هذا في قاعدة البيانات.', live); }, true);

  // <details> and radio groups already work natively. Signature boxes need a pen:
  const pad = c => {
    c.classList.add('demo-sig');
    const ctx = c.getContext('2d'); let down = false, last = null;
    const fit = () => { const r = c.getBoundingClientRect(); if (r.width && (c.width !== Math.round(r.width) || c.height !== Math.round(r.height))) { c.width = Math.round(r.width); c.height = Math.round(r.height); } };
    fit();
    const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener('pointerdown', e => { fit(); down = true; last = pt(e); c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!down) return; const p = pt(e); ctx.strokeStyle = getComputedStyle(c).color || '#0e1626'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; });
    ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { down = false; }));
  };
  document.querySelectorAll('canvas').forEach(pad);

  // file pickers: show the chosen name, upload nothing
  document.querySelectorAll('input[type=file]').forEach(i => i.addEventListener('change', () => toast('اختيرت ' + (i.files[0]?.name || 'صورة') + '. في النسخة الكاملة تُرفع وتُربط بالسجل.')));

  // clocks captured at a fixed time keep ticking
  document.querySelectorAll('[data-demo-clock]').forEach(el => setInterval(() => { el.textContent = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }, 1000));
})();
