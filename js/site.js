/* Page behaviour: smooth scroll, the three story beats, nav state, EcoTwin engine. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined';


/* ---------- v23: light mode, for weak devices only ----------
   Same layout, same words, same colours. On a phone that cannot keep up, the costly effects step down:
   half the dust, no drifting while the camera is still, no light gate between stations, no blur behind bars,
   smaller screen textures. It switches on from what the device reports (memory, cores, data saver), from
   frames the world measures (world.js), or from long freezes while the page is in use. ?lite=1 forces it, ?lite=0 never. */
{
  const html = document.documentElement, q = new URLSearchParams(location.search).get('lite'), n = navigator;
  const set = why => {
    if (q === '0' || html.classList.contains('lite')) return;
    html.classList.add('lite'); try { sessionStorage.setItem('lite', why); } catch (e) {}
    dispatchEvent(new CustomEvent('perf:lite', { detail: why }));
  };
  window.__perfLite = set;
  let was = null; try { was = sessionStorage.getItem('lite'); } catch (e) {}
  const weak = (n.deviceMemory && n.deviceMemory <= 2) || (n.hardwareConcurrency && n.hardwareConcurrency <= 2) || (n.connection && n.connection.saveData);
  if (q === '1') set('forced'); else if (weak) set('device'); else if (was) set(was);
  // four freezes over 200 ms while the visitor is on the page (not while an app is open full screen, which runs its own code)
  if (q !== '0' && 'PerformanceObserver' in window) {
    let hits = 0;
    // or the main thread blocked for more than 40% of any 5 s stretch
    const lt = [];
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) {
      if (performance.now() < 8000 || html.classList.contains('has-full')) continue;
      if (e.duration > 200 && ++hits >= 4) return set('freezes');
      lt.push(e); while (lt.length && lt[0].startTime < e.startTime - 5000) lt.shift();
      if (lt.reduce((s, x) => s + x.duration, 0) > 2000) return set('freezes');
    } }).observe({ type: 'longtask' }); } catch (e) {}
  }
  // frames across the whole page, not only while the 3D scene is on screen: 60 frames averaging under 20 fps
  if (q !== '0') {
    let last = 0, sum = 0, cnt = 0, on = false;
    const tick = t => {
      if (html.classList.contains('lite')) return;
      requestAnimationFrame(tick);
      const d = t - last; last = t;
      if (!on || document.hidden || html.classList.contains('has-full') || d > 1000) { sum = cnt = 0; return; }
      sum += d; if (++cnt >= 60) { if (sum / cnt > 50) set('frames'); sum = cnt = 0; }
    };
    addEventListener('load', () => setTimeout(() => { on = true; requestAnimationFrame(tick); }, 2000));
  }
}

let lenis = null;
if (!RM && typeof Lenis !== 'undefined') {
  lenis = window.__lenis = new Lenis({ lerp: 0.11, smoothWheel: true });
  if (G) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
  else { const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
}
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2) return;
  const el = $(id); if (!el) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(el, { offset: 0, duration: 1.4 }) : el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
}));

/* WhatsApp is primary when the owner has configured a valid link. */
{
  const group = document.querySelector('#contact .end__btns');
  if (group) {
    const wa = Array.from(group.querySelectorAll('a[href]')).find(a => {
      try { const u=new URL(a.href); return u.protocol==='https:' && u.hostname==='wa.me' && /^\/\d{7,15}\/?$/.test(u.pathname); } catch {return false;}
    });
    if (wa) {
      group.querySelectorAll('a.btn--amber').forEach(a=>{a.classList.remove('btn--amber');a.classList.add('btn--line');});
      wa.classList.remove('btn--line');wa.classList.add('btn','btn--amber');
      wa.textContent='تواصل معي على واتساب';wa.dataset.en='Contact me on WhatsApp';
      group.prepend(wa);
    }
  }
}
/* ---------- language: Arabic first; English from the EN button, ?lang=en, or the last choice ---------- */
{
  const html = document.documentElement, btn = $('#langBtn'), desc = $('meta[name=description]');
  const els = $$('[data-en]'), labs = $$('[data-en-label]');
  els.forEach(el => { el.dataset.ar = el.innerHTML; });
  labs.forEach(el => { el.dataset.arLabel = el.getAttribute('aria-label'); });
  const alts=$$('[data-en-alt]'); alts.forEach(el=>el.dataset.arAlt=el.getAttribute('alt'));
  const phs=$$('[data-en-ph]'); phs.forEach(el=>el.dataset.arPh=el.getAttribute('placeholder'));
  const META = {
    ar: [document.title, desc.content],
    en: [($('meta[name="x-title-en"]') || {}).content || 'Rayan Filfilan: systems from the Hajj field', ($('meta[name="x-description-en"]') || {}).content || desc.content]
  };
  let cur = 'ar';
  const set = l => {
    if (l === cur) return; cur = l;
    const en = l === 'en';
    html.lang = l; html.dir = en ? 'ltr' : 'rtl';
    els.forEach(el => { el.innerHTML = en ? el.dataset.en : el.dataset.ar; });
    document.querySelectorAll('[data-en-label]').forEach(el => { if (el.dataset.arLabel == null) el.dataset.arLabel = el.getAttribute('aria-label'); el.setAttribute('aria-label', en ? el.dataset.enLabel : el.dataset.arLabel); });
    alts.forEach(el=>el.setAttribute('alt', en?el.dataset.enAlt:el.dataset.arAlt));
    phs.forEach(el=>el.setAttribute('placeholder',en?el.dataset.enPh:el.dataset.arPh));
    [document.title, desc.content] = META[l];
    btn.textContent = en ? 'ع' : 'EN'; btn.lang = en ? 'ar' : 'en';
    btn.setAttribute('aria-label', en ? 'اقرأ بالعربية' : 'Read in English');
    try { localStorage.setItem('lang', l); } catch (e) {}
    const u = new URL(location.href); en ? u.searchParams.set('lang', 'en') : u.searchParams.delete('lang'); try { history.replaceState(null, '', u); } catch (e) {}
    dispatchEvent(new CustomEvent('langchange', { detail: l }));
  };
  btn.addEventListener('click', () => set(cur === 'ar' ? 'en' : 'ar'));
  let want = new URLSearchParams(location.search).get('lang');
  if (!want) { try { want = localStorage.getItem('lang'); } catch (e) {} }
  if (want === 'en') set('en');
}

/* ---------- manifesto: the words light up as you read down the page ---------- */
{
  const m = $('#manifest');
  let words = [], mTop = 0, mH = 1, lastK = -1;
  // v20: measured when the page changes size, not on every scroll event
  const measure = () => { const r = m.getBoundingClientRect(); mTop = r.top + scrollY; mH = r.height; lastK = -1; tick(); };
  const tick = () => {
    const top = mTop - scrollY, vh = innerHeight;
    const p = RM ? 1 : Math.min(1, Math.max(0, (vh * 0.88 - top) / (mH + vh * 0.45)));
    const k = Math.round(p * words.length); if (k === lastK) return; lastK = k;
    words.forEach((w, i) => w.classList.toggle('is-lit', i < k));
  };
  const split = () => {                                   // wrap each word in a span, keeping <em> around its words
    const walk = n => [...n.childNodes].forEach(c => {
      if (c.nodeType !== 3) return walk(c);
      const f = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach(t => {
        if (!t) return;
        if (/^\s+$/.test(t)) return f.append(t);
        const s = document.createElement('span'); s.className = 'w'; s.textContent = t; f.append(s);
      });
      c.replaceWith(f);
    });
    walk(m); words = $$('.w', m); requestAnimationFrame(measure);
  };
  addEventListener('scroll', tick, { passive: true });
  addEventListener('resize', measure); addEventListener('load', measure);
  if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
  addEventListener('langchange', split);
  split();
}

/* ---------- nav: dark over the night, light over the work ---------- */
{
  const nav = $('#nav'), path = $('#path');
  const links = $$('.nav__links a'), secs = links.map(a => $(a.getAttribute('href')));
  // v20: the sections' places are measured when the page changes size; a scroll only compares numbers
  let box = [], pBox = [0, 0], lastOn = -2, lastL = null, lastS = null;
  const rect = s => { if (!s) return [0, 0]; const r = s.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; };
  const measure = () => { pBox = rect(path); box = secs.map(rect); lastOn = -2; lastL = lastS = null; tick(); };
  const tick = () => {
    const y = scrollY + 40, onLight = pBox[0] <= y && pBox[1] > y, solid = scrollY > 40;
    if (onLight !== lastL) { lastL = onLight; nav.classList.toggle('is-light', onLight); }
    if (solid !== lastS) { lastS = solid; nav.classList.toggle('is-solid', solid); }
    const yy = scrollY + innerHeight * 0.4; let on = -1; box.forEach((b, i) => { if (b[0] <= yy && b[1] > yy) on = i; });
    if (on !== lastOn) { lastOn = on; links.forEach((a, i) => a.toggleAttribute('aria-current', i === on)); }
  };
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', measure); addEventListener('load', measure);
  if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
  tick(); requestAnimationFrame(measure);
}

/* ---------- LED headings switch on once, the first time they enter the screen ---------- */
if (!RM && 'IntersectionObserver' in window) {
  const leds = $$('.led');
  leds.forEach(el => el.classList.add('is-off'));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    requestAnimationFrame(() => requestAnimationFrame(() => e.target.classList.remove('is-off')));
  }), { threshold: 0.35 });
  leds.forEach(el => io.observe(el));
}

/* ---------- EcoTwin engine (assumptions from the hackathon case) ---------- */
/* Public representative: load the actual chat interface only on demand. */
{
  const launch=document.createElement('button');launch.id='rf-guide-launch';launch.type='button';launch.setAttribute('aria-haspopup','dialog');
  const mark=document.createElement('span');mark.textContent='RF';mark.setAttribute('aria-hidden','true');
  const label=document.createElement('span');launch.append(mark,label);const sync=()=>{label.textContent=document.documentElement.lang==='en'?'Ask my AI representative':'اسأل ممثّلي الرقمي';};sync();
  const style=document.createElement('link');style.rel='stylesheet';style.href='/css/guide.css';document.head.append(style);
  style.addEventListener('load',()=>document.body.append(launch),{once:true});
  addEventListener('langchange',sync);
  launch.onclick=async()=>{launch.disabled=true;try{const guide=await import('/js/guide.js');guide.openGuide();}catch{label.textContent=document.documentElement.lang==='en'?'Try again':'حاول مرة أخرى';}finally{launch.disabled=false;}};
}
{
  const kwh = $('#ecoKwh'), tar = $('#ecoTar');
  if (kwh && tar) {
    const AREA = 10000, UNIT = 45, SAVE = 0.35, CO2 = 0.4, YEARS = 5;
    const f = n => Math.round(n).toLocaleString('en-US');
    const run = () => {
      const base = +kwh.value, price = +tar.value;
      for (const el of [kwh, tar]) el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
      const saved = base * SAVE, annual = saved * price, cost = AREA * UNIT, life = annual * YEARS;
      const roi = (life - cost) / cost * 100, pay = cost / annual * 12;
      $('#ecoKwhO').textContent = f(base) + ' kWh';
      $('#ecoTarO').textContent = price.toFixed(2) + ' SAR';
      $('#ecoSave').textContent = f(annual) + ' SAR';
      $('#ecoCo2').textContent = (saved * CO2 / 1000).toFixed(0) + ' t';
      $('#ecoRoi').textContent = (roi > 0 ? '+' : '') + roi.toFixed(0) + '%';
      $('#ecoPay').textContent = f(pay) + ' mo';
      const v = $('#ecoVerdict'), good = roi >= 0;
      v.className = 'eco__verdict ' + (good ? 'good' : 'bad');
      v.textContent = good ? 'تسدد تكلفتها خلال 5 سنوات. القرار: نفّذ.' : 'ما تسدد تكلفتها خلال 5 سنوات. القرار: لا تدفع.';
    };
    kwh.addEventListener('input', run); tar.addEventListener('input', run); run();
  }
}

/* ---------- v20: a frame-rate meter, to test on a real phone: ?fps in the address, or touch the screen with three fingers ---------- */
{
  let d = null;
  const show = () => {
    if (d) { d.remove(); d = null; return; }
    d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;font:600 12px/1.35 ui-monospace,monospace;color:#7CFC9A;background:rgba(0,0,0,.75);padding:6px 9px;border-radius:6px;pointer-events:none;white-space:pre;direction:ltr';
    document.body.append(d);
    const me = d; let n = 0, t0 = performance.now(), l = t0, worst = 0, jank = 0, all = 0, sum = 0;
    const f = t => { if (d !== me) return; const dt = t - l; l = t; n++; all++; sum += dt; if (dt > worst) worst = dt; if (dt > 50) jank++;
      if (t - t0 >= 1000) { d.textContent = `${Math.round(n * 1000 / (t - t0))} fps   worst ${worst.toFixed(0)} ms\njank>50ms ${jank}   avg ${(sum / all).toFixed(1)} ms${window.__glPR ? '\nres x' + window.__glPR() : ''}`; n = 0; t0 = t; worst = 0; }
      requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };
  if (/[?&#]fps(=|&|$)/.test(location.search + location.hash)) show();
  addEventListener('touchstart', e => { if (e.touches.length === 3) show(); }, { passive: true });
}
