/* The Orbit.
   One 3D space. Scroll flies the camera: the name, three numbers from the field, five projects, then the exit.
   The projects are real screens (captured from the running apps) floating in space; any screen opens live.
   One WebGL canvas draws the dust, the ground grid, the screens and the project numbers with one camera;
   CSS3D carries the type (real DOM, so it stays selectable and translatable) and, at a stop, the one live app.
   Without WebGL2 the screens fall back to DOM buttons in CSS3D. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { CSS3DRenderer, CSS3DObject } from './vendor/CSS3DRenderer.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// v23: light mode for weak devices (set in site.js, or below when the frames are too slow)
let LITE = html.classList.contains('lite');
addEventListener('perf:lite', () => { LITE = true; dirty = true; });
const en = () => html.lang === 'en';
const P = window.PROJECTS || {};
// v21: what the owner can tune from the admin panel (js/config.js); every default is the look as designed
const CFG = Object.assign({ dust: 1, warp: 1, tilt: 1, haptic: true, portal: true, ease: 0.09, live: true, parallax: 1 }, window.SITE_CONFIG || {});
// v21: files replaced from the admin panel live in storage; this maps a site path to its stored copy
const FILE = p => (window.SITE_FILES && window.SITE_FILES[p]) || p;
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

const world = $('#work'), view = $('.world__view'), hud = $('#hud'), track = $('#track'), tip = $('#wtip');
const panels = Object.fromEntries($$('.hud__p', hud).map(p => [p.dataset.s, p]));

/* ---------- what lives where ---------- */
// screen: [image, device, x, y, z, rotateY, view index, screen index]
const SHOTS = {
  hom:    [['wifada-dash', 'desk', 0, 0, 0, 0, 0, 0], ['wifada-screen', 'desk', 1350, 560, -1000, -22, 0, 1], ['wifada-forms', 'desk', -1400, -520, -800, 20, 0, 5],
           ['wifada-insp', 'phone', 880, -420, 420, -14, 1, 1], ['wifada-guide', 'phone', -940, 420, 260, 16, 2, 0]],
  pjp:    [['pjp-op', 'desk', 0, 0, 0, 0, 1, 0], ['pjp-portal', 'phone', 980, 300, 380, -16, 0, 0], ['pjp-docs', 'phone', -1020, -200, 300, 18, 0, 2],
           ['pjp-field', 'desk', -300, 760, -1300, 6, 1, 5]],
  cmp:    [['cmp-main', 'desk', 0, 0, 0, 0, 0, 0], ['cmp-low', 'desk', 1250, -560, -900, -20, 0, 0]],
  raqeeb: [['raq-main', 'desk', 0, 0, 0, 0, 0, 0], ['raq-low', 'crop', -1150, -520, 420, 16, 0, 0]],
  eco:    [['eco-dash', 'desk', 0, 0, 0, 0, 0, 0], ['eco-sim', 'desk', 1350, 520, -1000, -22, 0, 1], ['eco-ana', 'desk', -1380, -480, -900, 20, 0, 2]]
};
const SIZE = { desk: [1600, 1000], phone: [440, 952], crop: [960, 480] };
Object.assign(SHOTS, window.PROJECT_SHOTS || {});
const PJ = (window.PROJECT_ORDER || Object.keys(SHOTS)).filter(k => P[k] && panels[k]);
// v21: the site's accent (theme colour from the admin panel) also lights the dust between projects
const AMBER = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim() || '#ffae3b';
const BG = { intro: '#05070d', f: '#080c17', end: '#05070d' };
const projStyle = k => { const cs = getComputedStyle(panels[k]); return { bg: cs.getPropertyValue('--cbg').trim(), ac: cs.getPropertyValue('--cac').trim() }; };

// stations, in flight order; w = share of the scroll
// v21: one stop between the name and the work: «باختصار», three facts before the projects
const ST = [{ id: 'intro', z: 0, w: 1 }, { id: 'f0', z: -3400, w: 1.1, x: 0 }];
PJ.forEach((k, i) => ST.push({ id: k, z: -10600 - i * 5200, w: 1.45, x: 0, proj: true }));
ST.push({ id: 'end', z: ST[ST.length - 1].z - 5200, w: 1 });
ST.forEach(s => { s.x = s.x || 0; s.x0 = s.x; s.bg = s.proj ? projStyle(s.id).bg : (BG[s.id] || BG.f); s.ac = s.proj ? projStyle(s.id).ac : AMBER; });
const TOTAL = ST.reduce((a, s) => a + s.w, 0);
let acc = 0; ST.forEach(s => { s.c = acc; acc += s.w; });
const TRAVEL = RM ? 0.04 : 0.36;
world.style.height = `calc(${(TOTAL * 92).toFixed(0)}vh + 100vh)`;

/* ---------- renderers ---------- */
const cam = new THREE.PerspectiveCamera(45, 1, 10, 60000);
const css = new CSS3DRenderer();
$('#w3d').appendChild(css.domElement);
const cssScene = new THREE.Scene();

// A small WebGL2 point renderer in place of THREE.WebGLRenderer: the same shader, blending and buffers,
// without shipping the whole renderer. It reads the same THREE camera the CSS3D layer uses.
let gl = null, uni = null, nameCloud = null;
{
  const cv = $('#wgl');
  let c = null;
  try { c = cv.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }); } catch (e) { c = null; }
  if (c) {
    let PR = Math.min(devicePixelRatio || 1, 1.75), cw = 1, ch = 1, tl = 0, ta = 0, tn = 0;
    const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
    const vs = head + `in vec3 position; in vec3 aT; in float aS; uniform mat4 modelViewMatrix, projectionMatrix; uniform float uPR, uSize, uT, uForm, uV; out float vA; out float vS;
      void main(){ vec3 p = mix(position, aT, uForm); p.y += sin(uT*.3 + aS*40.) * 18. * aS * (1. - uForm * .85);
        vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uSize * (.5 + aS) * uPR * (1100. / max(d, 1.)) * (1. + uV * (.35 + aS));
        vA = smoothstep(17000., 2500., d) * smoothstep(60., 600., d) * (1. + uV * .7); vS = aS; }`;
    const fs = head + `uniform vec3 uC; uniform float uA; in float vA; in float vS; layout(location = 0) out highp vec4 pc_fragColor;
      void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard;
        vec3 col = mix(vec3(1.), uC, .55 + vS * .45); pc_fragColor = vec4(col, vA * uA * (1. - r * 2.)); }`;
    const sh = (t, src) => { const o = c.createShader(t); c.shaderSource(o, src); c.compileShader(o); return o; };
    const prog = c.createProgram(); c.attachShader(prog, sh(c.VERTEX_SHADER, vs)); c.attachShader(prog, sh(c.FRAGMENT_SHADER, fs)); c.linkProgram(prog);
    if (c.getProgramParameter(prog, c.LINK_STATUS)) {
      const U = n => c.getUniformLocation(prog, n), aPos = c.getAttribLocation(prog, 'position'), aS = c.getAttribLocation(prog, 'aS'), aT = c.getAttribLocation(prog, 'aT');
      const u = { mv: U('modelViewMatrix'), pr: U('projectionMatrix'), uPR: U('uPR'), uSize: U('uSize'), uT: U('uT'), uC: U('uC'), uA: U('uA'), uForm: U('uForm'), uV: U('uV') };
      const cloud = (pos, s, size, alpha, target) => {
        const vao = c.createVertexArray(); c.bindVertexArray(vao);
        const b1 = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, b1); c.bufferData(c.ARRAY_BUFFER, pos, c.STATIC_DRAW); c.enableVertexAttribArray(aPos); c.vertexAttribPointer(aPos, 3, c.FLOAT, false, 0, 0);
        const b2 = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, b2); c.bufferData(c.ARRAY_BUFFER, s, c.STATIC_DRAW); c.enableVertexAttribArray(aS); c.vertexAttribPointer(aS, 1, c.FLOAT, false, 0, 0);
        let b3 = b1; // without a target, a point's target is itself
        if (target) { b3 = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, b3); c.bufferData(c.ARRAY_BUFFER, target, c.DYNAMIC_DRAW); }
        c.bindBuffer(c.ARRAY_BUFFER, b3); c.enableVertexAttribArray(aT); c.vertexAttribPointer(aT, 3, c.FLOAT, false, 0, 0);
        c.bindVertexArray(null); return { vao, n: s.length, size, alpha, form: 0, tb: target ? b3 : null };
      };
      const zMin = ST[ST.length - 1].z - 6000, zMax = 4000, clouds = [];
      { // dust (same draws from Math.random, in the same order, as before)
        const n = Math.round((innerWidth < 760 ? 2600 : 6000) * Math.min(3, Math.max(0, num(CFG.dust, 1)))), pos = new Float32Array(n * 3), s = new Float32Array(n);
        for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - .5) * 14000; pos[i * 3 + 1] = (Math.random() - .5) * 7000; pos[i * 3 + 2] = zMin + Math.random() * (zMax - zMin); s[i] = Math.random(); }
        const d = cloud(pos, s, 7, .55); d.half = n >> 1; clouds.push(d);
      }
      { // the ground: a grid of lights, like a city seen from above at night
        const step = innerWidth < 760 ? 420 : 300, pts = [], s = [];
        for (let z = zMax; z > zMin; z -= step) for (let x = -7200; x <= 7200; x += step) { pts.push(x, -1700, z); s.push(Math.random() < .08 ? 1 : Math.random() * .35); }
        clouds.push(cloud(new Float32Array(pts), new Float32Array(s), 6, .7));
      }
      { // the name: dust that gathers into "Rayan Filfilan" when the page opens, and scatters with the first scroll
        const n = innerWidth < 760 ? 1500 : 3400, pos = new Float32Array(n * 3), s = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = 1400 + Math.random() * 3600;
          pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.sin(a) * r * .6; pos[i * 3 + 2] = -2600 + Math.random() * 3400; s[i] = .25 + Math.random() * .75;
        }
        nameCloud = cloud(pos, s, 4.2, .95, new Float32Array(pos));
        clouds.push(nameCloud);
      }
      const color = new THREE.Color(AMBER), m16 = new Float32Array(16), p16 = new Float32Array(16);
      uni = { uC: { value: color }, uT: { value: 0 }, uV: { value: 0 } };
      let vw = 0, vh = 0;
      window.__glPR = () => PR;
      gl = {
        ctx: c, PR, after: null, head,
        // v20: if a phone cannot keep up while the camera moves (frames over 24 ms on average), draw this canvas at a lower
        // resolution, a quarter step at a time, never below 1; a phone that keeps up never changes
        tune(t, calm) {
          if (calm > 3 || document.hidden) { tl = 0; ta = tn = 0; return; }
          if (tl) { const d = t - tl; if (d < 100) { ta += d; tn++; } }
          tl = t;
          if (tn >= 45 && ta / tn > 40 && !LITE) { PR = 1; gl.PR = PR; gl.setSize(cw, ch); dirty = true; if (window.__perfLite) window.__perfLite('frames'); ta = tn = 0; } // v23: far too slow: straight to the lightest settings
          if (tn >= 90) { if (ta / tn > 24 && PR > 1) { PR = Math.max(1, PR - .25); gl.PR = PR; gl.setSize(cw, ch); dirty = true; } else if (ta / tn > 28 && !LITE && window.__perfLite) window.__perfLite('frames'); ta = tn = 0; }
        },
        setSize(w, h) { cw = w; ch = h; cv.width = Math.floor(w * PR); cv.height = Math.floor(h * PR); vw = Math.round(w * PR); vh = Math.round(h * PR); }, // viewport rounds like three.js
        setTarget(k, arr) { c.bindBuffer(c.ARRAY_BUFFER, k.tb); c.bufferSubData(c.ARRAY_BUFFER, 0, arr); c.bindBuffer(c.ARRAY_BUFFER, null); },
        render(camera) {
          camera.updateMatrixWorld();
          c.viewport(0, 0, vw, vh);
          c.clearColor(0, 0, 0, 0); c.clear(c.COLOR_BUFFER_BIT | c.DEPTH_BUFFER_BIT);
          c.enable(c.DEPTH_TEST); c.depthFunc(c.LEQUAL); c.depthMask(false);
          c.enable(c.BLEND); c.blendEquation(c.FUNC_ADD); c.blendFunc(c.SRC_ALPHA, c.ONE);
          c.useProgram(prog);
          m16.set(camera.matrixWorldInverse.elements); p16.set(camera.projectionMatrix.elements);
          c.uniformMatrix4fv(u.mv, false, m16); c.uniformMatrix4fv(u.pr, false, p16);
          c.uniform1f(u.uPR, PR); c.uniform1f(u.uT, uni.uT.value); c.uniform1f(u.uV, uni.uV.value); c.uniform3f(u.uC, color.r, color.g, color.b);
          for (const k of clouds) { c.uniform1f(u.uSize, k.size); c.uniform1f(u.uA, k.alpha); c.uniform1f(u.uForm, k.form); c.bindVertexArray(k.vao); c.drawArrays(c.POINTS, 0, LITE && k.half ? k.half : k.n); }
          c.bindVertexArray(null);
          if (gl.after) gl.after(camera);
        }
      };
    }
  }
}

/* ---------- objects ---------- */
const objs = []; // { o: CSS3DObject, el }
const add = (el, x, y, z, ry = 0) => {
  const o = new CSS3DObject(el); o.position.set(x, y, z); o.rotation.y = THREE.MathUtils.degToRad(ry);
  cssScene.add(o); objs.push({ o, el, op: -1 }); return o;
};
// type: the name, the three field numbers, the exit word
$$('.w3-src [data-obj]').forEach(el => {
  const s = ST.find(x => x.id === el.dataset.obj); if (!s) return;
  add(el, s.x, s.id === 'name' ? 0 : 60, s.z);
});
add($('[data-obj="name"]'), 0, 40, 0);
// screens
const scrLabel = (k, vi, si) => { const v = P[k] && P[k].views[vi]; const s = v && v.s[si]; return s ? (en() ? s[2] : s[1]) : ''; };
const screens = [], panels3 = []; // DOM screens (no WebGL) | WebGL screens and project numbers
PJ.forEach((k, pi) => {
  const s = ST.find(x => x.id === k), { ac } = s;
  SHOTS[k].forEach(([img, dev, x, y, z, ry, vi, si], j) => {
    const [w, h] = SIZE[dev];
    if (gl) { // v19: drawn by WebGL (see "the screens, drawn by WebGL" below)
      const o = new THREE.Object3D(); o.position.set(s.x + x, y, s.z + z); o.rotation.y = THREE.MathUtils.degToRad(ry);
      const S = { k, vi, si, j, dev, w, h, ac, img, o, q: 0, live: false };
      panels3.push(S); objs.push({ o, el: null, gl: S, op: -1, base: { st: s, x, y, z: s.z + z, ry } });
      return;
    }
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'scr scr--' + dev; b.tabIndex = -1; b.style.cssText = `width:${w}px;height:${h}px;--cac:${ac}`;
    b.dataset.k = k; b.dataset.vi = vi; b.dataset.si = si;
    b.innerHTML = `<span class="scr__in"><img data-src="${FILE(`img/shots/${img}.webp`)}" alt="" draggable="false" decoding="async"></span><span class="scr__cap"><b>${String(j + 1).padStart(2, '0')}</b><span></span></span>`;
    screens.push(b);
    const o = add(b, s.x + x, y, s.z + z, ry); objs[objs.length - 1].base = { st: s, x, y, z: s.z + z, ry };
  });
  // the project number, huge and faint, behind its screens
  if (gl) {
    const o = new THREE.Object3D(); o.position.set(s.x, 300, s.z - 3200);
    const N = { pn: true, txt: String(pi + 1).padStart(2, '0'), ac, o, q: 0 };
    panels3.push(N); objs.push({ o, el: null, gl: N, op: -1, base: { st: s, x: -2300, y: 300, z: s.z - 3200, ry: 0 } });
    return;
  }
  const n = document.createElement('div'); n.className = 'w3 w3--pn'; n.style.setProperty('--cac', ac); n.textContent = String(pi + 1).padStart(2, '0');
  add(n, s.x, 300, s.z - 3200); objs[objs.length - 1].base = { st: s, x: -2300, y: 300, z: s.z - 3200, ry: 0 };
});
const drawCaps = () => screens.forEach(b => { b.querySelector('.scr__cap span').textContent = scrLabel(b.dataset.k, +b.dataset.vi, +b.dataset.si); b.setAttribute('aria-label', scrLabel(b.dataset.k, +b.dataset.vi, +b.dataset.si)); });
drawCaps(); addEventListener('langchange', drawCaps);

// click a screen: fly into the app
let down = null;
view.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
view.addEventListener('click', e => {
  if (e.target.closest('.hud__p, .track, a, button')) return; // the text panels and their buttons are not screens
  if (gl) { // v19: the screens are in WebGL, so the click is a ray
    if (!glScr || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8)) return;
    const S = glScr.pick(e.clientX, e.clientY); if (S && window.openApp) openApp(S.k, S.vi, S.si); return;
  }
  const b = e.target.closest('.scr'); if (!b) return;
  if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  window.openApp && openApp(b.dataset.k, +b.dataset.vi, +b.dataset.si);
});
if (!gl) view.addEventListener('pointerover', e => { const b = e.target.closest('.scr'); view.classList.toggle('is-hover', !!b); });
let ptr = null, ptrMoved = false; // the pointer, for picking in WebGL (fine pointers only: a tap is a click)
view.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') { ptr = [e.clientX, e.clientY]; ptrMoved = true; } }, { passive: true });
view.addEventListener('pointerleave', () => { ptr = null; ptrMoved = true; });

/* ---------- camera poses ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAN = Math.tan(THREE.MathUtils.degToRad(22.5));
let W = 1, H = 1, mobile = false;
function pose(s) {
  const asp = W / H, dir = en() ? -1 : 1; // HUD sits at the reading start; the cluster on the other side
  if (s.proj) {
    if (mobile) { const D = 1750 / (0.96 * 2 * TAN * asp); const vh = 2 * D * TAN; return { p: V(s.x, -vh * 0.2, s.z + D), l: V(s.x, -vh * 0.2, s.z) }; }
    const D = 3300, vw = 2 * D * TAN * asp;
    return { p: V(s.x + dir * vw * 0.1, 120, s.z + D), l: V(s.x + dir * vw * 0.18, 0, s.z) };
  }
  const wOf = id => { const e = $(`[data-obj="${id}"]`); return e ? e.offsetWidth : 1500; };
  if (s.id === 'intro') { const D = Math.max(mobile ? 1600 : 2500, wOf('name') / (0.9 * 2 * TAN * asp)); return { p: V(0, -D * .08, D), l: V(0, -D * .08, 0) }; }
  if (s.id === 'end') { const D = Math.max(mobile ? 1300 : 1900, wOf('end') / (0.8 * 2 * TAN * asp)); return { p: V(0, 0, s.z + D), l: V(0, 0, s.z) }; }
  const D = Math.max(mobile ? 1200 : 1700, wOf(s.id) / (0.85 * 2 * TAN * asp)); // field numbers
  return { p: V(s.x * (mobile ? 0 : .35), 40, s.z + D), l: V(mobile ? s.x : s.x * .8, mobile ? -D * .12 : 40, s.z) };
}
const dolly = (ps, h) => ({ p: ps.p.clone().lerp(ps.l, h * (RM ? 0 : 0.1)), l: ps.l.clone() }); // a copy: the parallax below must not move the saved pose
let poses = [];
function layout() {
  dirty = true; if (typeof sampleName === 'function') queueMicrotask(sampleName);
  if (typeof bakeGlows === 'function') queueMicrotask(bakeGlows);
  W = view.clientWidth; H = view.clientHeight; mobile = W < 760;
  cam.aspect = W / H; cam.updateProjectionMatrix();
  css.setSize(W, H); if (gl) gl.setSize(W, H);
  ST.forEach(s => { s.x = s.x0 * (en() ? -1 : 1); });
  poses = ST.map(pose);
  // screens lean away from the text column: whatever sits on the HUD side is pulled in (mirrored in English)
  const dir = en() ? -1 : 1;
  objs.forEach(({ o, base }) => { if (!base) return;
    const x = mobile ? base.x * .8 : (base.x > 0 ? base.x * .42 : base.x * 1.08);
    o.position.set(base.st.x + dir * x, base.y, base.z); o.rotation.y = THREE.MathUtils.degToRad(base.ry * dir); });
  // the exit word and the field numbers sit where their camera looks
  objs.forEach(({ o, el }) => { const id = el && el.dataset && el.dataset.obj; if (!id || id === 'name') return; const i = ST.findIndex(s => s.id === id); if (i >= 0) o.position.set(poses[i].l.x, poses[i].l.y, ST[i].z);
    // v21: the «باختصار» word sits on the empty side, clear of its facts (beside them on desktop, above them on phones)
    if (id === 'f0') { const D = poses[i].p.z - poses[i].l.z, vh = 2 * D * TAN;
      if (mobile) o.position.y += vh * .3; else o.position.x += (en() ? 1 : -1) * vh * (W / H) * .22; } });
  fitScreens();
}
// every screen and its caption lands inside the free part of the view at its stop: below the bar, above the station
// track, clear of the text panel (beside it on desktop, under it on phones). Measured from the real layout, in pixels,
// then moved in the camera's own plane, so the composition keeps its depth and only what would be cut is pulled in.
const fitCam = new THREE.PerspectiveCamera(45, 1, 10, 60000), fv = new THREE.Vector3(), fr = new THREE.Vector3(), fu = new THREE.Vector3();
function fitScreens() {
  const nav = $('#nav'), top = (nav ? nav.offsetHeight : 72) + (mobile ? 10 : 18), trackTop = track.getBoundingClientRect().top - view.getBoundingClientRect().top;
  const vr = view.getBoundingClientRect(), rtl = !en();
  ST.forEach((st, i) => {
    if (!st.proj) return;
    const pn = panels[st.id], pr = pn ? pn.getBoundingClientRect() : null;
    let R;
    if (mobile) { const head = pn && pn.querySelector('.hud__n'), ht = head ? head.getBoundingClientRect().top - vr.top : H * .5; R = { l: 12, r: W - 12, t: top, b: ht - 18 }; }
    else { const hl = pr ? pr.left - vr.left : W * .66, hr = pr ? pr.right - vr.left : W * .34;
      R = rtl ? { l: 20, r: hl - 28, t: top, b: trackTop - 16 } : { l: hr + 28, r: W - 20, t: top, b: trackTop - 16 }; }
    const mine = objs.filter(ob => ob.base && ob.base.st === st && !(ob.gl ? ob.gl.pn : (ob.el && ob.el.classList.contains('w3--pn'))));
    const dims = ob => ob.gl ? [ob.gl.w, ob.gl.h] : [ob.el.offsetWidth, ob.el.offsetHeight];
    const off = new THREE.Vector3(), tgt = new THREE.Vector3();
    const setCam = k => { const ps = dolly(poses[i], .6); fitCam.aspect = W / H; tgt.copy(ps.l).add(off);
      fitCam.position.copy(tgt).addScaledVector(fv.copy(ps.p).sub(ps.l), k); fitCam.up.set(0, 1, 0); fitCam.lookAt(tgt); fitCam.updateProjectionMatrix(); fitCam.updateMatrixWorld(); };
    const groupBox = () => mine.map(box).reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])], [1e9, -1e9, 1e9, -1e9]);
    const box = ob => { const [w, h] = dims(ob); ob.o.updateMatrixWorld(true); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [cx, cy] of [[-w / 2, h / 2], [w / 2, h / 2], [-w / 2, -h / 2 - 130], [w / 2, -h / 2 - 130]]) { // 130: the caption under it
        const q = new THREE.Vector3(cx, cy, 0).applyMatrix4(ob.o.matrixWorld).project(fitCam);
        const sx = (q.x + 1) / 2 * W, sy = (1 - q.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      return [x0, x1, y0, y1]; };
    // 1. step the camera back along its own line of sight until the whole group fits (at most 1.45×): the
    //    composition is kept, only smaller
    //    each step first pans so the group is centred in the free area (cheaper than stepping back)
    const right = new THREE.Vector3(), up = new THREE.Vector3();
    const centre = k => { for (let it = 0; it < 3; it++) { setCam(k); const [x0, x1, y0, y1] = groupBox();
      const dx = (R.l + R.r) / 2 - (x0 + x1) / 2, dy = (R.t + R.b) / 2 - (y0 + y1) / 2; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break;
      right.setFromMatrixColumn(fitCam.matrixWorld, 0); up.setFromMatrixColumn(fitCam.matrixWorld, 1);
      const wpp = 2 * fitCam.position.distanceTo(tgt) * TAN / H; off.addScaledVector(right, -dx * wpp).addScaledVector(up, dy * wpp); } };
    // on a phone the free area is small: a modest step back and centring only. Pulling objects sideways there drags
    // far ones (near the camera) into view, huge and faded, so phones keep the composition and accept a slight crop
    const KMAX = mobile ? 1.2 : 1.45;
    let k = 1;
    // never back the camera up to within 1400 units of the stop before it (its type would fill the view, cut)
    const prevZ = i > 0 ? ST[i - 1].z : Infinity, kOk = kk => { setCam(kk); return fitCam.position.z < prevZ - 1400; };
    for (; k < KMAX && kOk(k + .05); k += .05) { centre(k); const [x0, x1, y0, y1] = groupBox(); if (x0 >= R.l && x1 <= R.r && y0 >= R.t && y1 <= R.b) break; }
    k = Math.min(k, KMAX); centre(k);
    { const l = poses[i].l, d = poses[i].p.clone().sub(l).multiplyScalar(k); l.add(off); poses[i].p.copy(l).add(d); }
    // 2. what still does not fit is pulled in, in the camera's plane
    if (mobile) return;
    fr.setFromMatrixColumn(fitCam.matrixWorld, 0); fu.setFromMatrixColumn(fitCam.matrixWorld, 1);
    const fwd = new THREE.Vector3(); fitCam.getWorldDirection(fwd);
    mine.forEach(ob => {
      for (let it = 0; it < 3; it++) {
        const [x0, x1, y0, y1] = box(ob);
        const fit = (a0, a1, lo, hi) => a1 - a0 > hi - lo ? (lo + hi) / 2 - (a0 + a1) / 2 : a0 < lo ? lo - a0 : a1 > hi ? hi - a1 : 0;
        const dx = fit(x0, x1, R.l, R.r), dy = fit(y0, y1, R.t, R.b);
        if (Math.abs(dx) < .5 && Math.abs(dy) < .5) break;
        const dist = fv.copy(ob.o.position).sub(fitCam.position).dot(fwd), wpp = 2 * dist * TAN / H; // world units per pixel at its depth
        ob.o.position.addScaledVector(fr, dx * wpp).addScaledVector(fu, -dy * wpp);
      }
    });
  });
}

/* ---------- scroll → flight ---------- */
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const col = new THREE.Color(), colA = new THREE.Color(), colB = new THREE.Color();
let target = 0, cur = 0, mx = 0, my = 0, tmx = 0, tmy = 0, active = 'intro', lastBg = '';
let calm = 0, dirty = true;
const drip = $('.hud__scroll i'); let dripT = 0;
// v20: the world's place on the page is measured only when the page changes size, never inside a frame, so no frame
// forces the browser to lay the page out again just to read where the world is
let wTop = 0, wH = 1;
const measure = () => { const r = world.getBoundingClientRect(); wTop = r.top + scrollY; wH = r.height; };
measure(); addEventListener('load', measure); addEventListener('resize', measure);
if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
const progress = () => clamp((scrollY - wTop) / Math.max(1, wH - innerHeight));
addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; tmx = e.clientX / innerWidth * 2 - 1; tmy = e.clientY / innerHeight * 2 - 1; }, { passive: true });
// v20: on a phone the world leans with the phone, as the mouse leans it on a desktop. The rest pose follows the way the
// phone is held (it drifts to the current angle), and tremor under a small step is ignored so a still phone stays calm
let gyro = false;
if (!RM && num(CFG.tilt, 1) > 0 && window.DeviceOrientationEvent && matchMedia('(pointer: coarse)').matches) {
  let b0 = null, g0 = null;
  const on = e => {
    if (e.beta == null || !mobile) return;
    const ang = (screen.orientation && screen.orientation.angle) || 0, sw = ang === 90 || ang === -90 || ang === 270;
    let gx = sw ? e.beta * (ang === 90 ? 1 : -1) : e.gamma, gy = sw ? -e.gamma * (ang === 90 ? 1 : -1) : e.beta;
    if (b0 === null) { b0 = gy; g0 = gx; }
    b0 += (gy - b0) * .004; g0 += (gx - g0) * .004;
    const nx = clamp((gx - g0) / 20, -1, 1), ny = clamp((gy - b0) / 20, -1, 1);
    if (Math.abs(nx - tmx) > .012 || Math.abs(ny - tmy) > .012) { tmx = nx; tmy = ny; }
    gyro = true;
  };
  let started = false;
  const start = () => { if (started) return; started = true; addEventListener('deviceorientation', on, { passive: true }); };
  start(); // Android sends the angles without asking
  if (typeof DeviceOrientationEvent.requestPermission === 'function') { // iOS sends nothing until asked, once, after a tap
    let sx = 0, sy = 0;
    addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    const ask = e => { const t = e.changedTouches[0]; if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) return; removeEventListener('touchend', ask);
      DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') start(); }).catch(() => {}); };
    addEventListener('touchend', ask, { passive: true });
  }
}

function setActive(id) {
  if (id === active) return; active = id;
  if (CFG.haptic !== false && PJ.includes(id) && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive && matchMedia('(pointer: coarse)').matches) try { navigator.vibrate(8); } catch (e) {}
  clearTimeout(liveT); if (PJ.includes(id)) liveT = setTimeout(() => goLive(id), 1100); else dropLive();
  Object.entries(panels).forEach(([k, p]) => { const on = k === id; p.classList.toggle('is-on', on); p.toggleAttribute('inert', !on); });
  // the scroll hint keeps a main-thread animation running; pause it once the intro panel has faded out (0.5 s)
  if (drip) { clearTimeout(dripT); if (id === 'intro') drip.style.animationPlayState = ''; else dripT = setTimeout(() => { drip.style.animationPlayState = 'paused'; }, 600); }
  $$('button', track).forEach(b => b.setAttribute('aria-current', b.dataset.s === id || (b.dataset.s === 'f0' && /^f\d$/.test(id))));
  view.classList.toggle('is-proj', PJ.includes(id));
}
Object.entries(panels).forEach(([k, p]) => p.toggleAttribute('inert', k !== 'intro'));


/* ---------- v18: the name, gathered from the dust ---------- */
const nameEl = $('[data-obj="name"]'), nameH = nameEl && nameEl.querySelector('h1');
let formT0 = 0, formReady = false, sampling = 0;
const easeOut = v => 1 - Math.pow(1 - v, 3);
const sampleName = async () => {
  if (!gl || !nameCloud || !nameH) return;
  const run = ++sampling, cs = getComputedStyle(nameH);
  try { await document.fonts.load(`${cs.fontWeight} 100px ${cs.fontFamily}`); } catch (e) { /* draw with what is there */ }
  if (run !== sampling) return;
  const W = nameEl.offsetWidth, H = nameEl.offsetHeight; if (!W || !H) return;
  const sc = Math.min(1, 560 / W), cw = Math.ceil(W * sc), ch = Math.ceil(H * sc);
  const cnv = document.createElement('canvas'); cnv.width = cw; cnv.height = ch;
  const x = cnv.getContext('2d', { willReadFrequently: true });
  x.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * sc}px ${cs.fontFamily}`;
  const ls = parseFloat(cs.letterSpacing); if (ls) try { x.letterSpacing = ls * sc + 'px'; } catch (e) { /* older canvas */ }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = html.dir || 'rtl'; x.fillStyle = '#fff';
  x.fillText(nameH.textContent.trim(), cw / 2, ch / 2);
  const d = x.getImageData(0, 0, cw, ch).data, hits = [];
  for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) if (d[(py * cw + px) * 4 + 3] > 140) hits.push(px, py);
  if (!hits.length) return;
  const n = nameCloud.n, t = new Float32Array(n * 3), m = hits.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (Math.random() * m | 0) * 2;
    t[i * 3] = (hits[j] + Math.random()) / sc - W / 2;
    t[i * 3 + 1] = -((hits[j + 1] + Math.random()) / sc - H / 2) + 40;
    t[i * 3 + 2] = -40 + Math.random() * 80;
  }
  gl.setTarget(nameCloud, t);
  if (!formReady) { formReady = true; formT0 = performance.now(); }
  dirty = true;
};

/* ---------- v18.1: glows baked once ----------
   A blurred text-shadow on 330–420px type is re-blurred every time the camera changes its
   scale: it was ~65% of all raster work in a flight. The same shadows (CSS blur r ⇒ σ = r/2,
   canvas shadowBlur r ⇒ σ = r/2) are drawn once into a canvas that sits behind the text. */
const GLOWS = [
  ['.w3--name h1', [[60, 'rgba(255,174,59,.35)'], [4, 'rgba(255,255,255,.5)']]],
  ['.w3--num', [[80, 'rgba(255,174,59,.45)']]],
  ['.w3--end p', [[90, 'rgba(255,174,59,.5)']]]
];
const bakeOne = (host, layers) => {
  const W = host.offsetWidth, H = host.offsetHeight; if (!W || !H) return; // hidden: the observer bakes it when it shows
  const key = [host.textContent, W, H, html.lang].join('|'); if (host.dataset.gk === key) return;
  const pad = Math.ceil(Math.max(...layers.map(l => l[0])) * 1.6);
  const kids = [...host.children].filter(k => k.tagName !== 'CANVAS');
  const runs = kids.length ? kids.filter(k => !k.matches('span[data-en]')) : [host]; // span[data-en] carries no glow (site.css)
  if (!runs.length) return;
  let c = host.querySelector(':scope > canvas.glow');
  if (!c) { c = document.createElement('canvas'); c.className = 'glow'; c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:absolute;width:0;height:0'; host.prepend(c); } // out of flow before anything is measured
  c.width = W + pad * 2; c.height = H + pad * 2;
  c.style.cssText = `position:absolute;z-index:-1;pointer-events:none;left:${-pad}px;top:${-pad}px;width:${W + pad * 2}px;height:${H + pad * 2}px`;
  const x = c.getContext('2d');
  for (const r of runs) {
    const cs = getComputedStyle(r), txt = r.textContent.trim(); if (!txt) continue;
    x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const ls = parseFloat(cs.letterSpacing); try { x.letterSpacing = (ls || 0) + 'px'; } catch (e) { /* older canvas */ }
    x.direction = cs.direction; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const m = x.measureText(txt), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
    const inline = cs.display === 'inline', L = parseFloat(cs.lineHeight) || (A + D);
    const ox = r === host ? 0 : r.offsetLeft, oy = r === host ? 0 : r.offsetTop;
    const bx = pad + ox + r.offsetWidth / 2, by = pad + oy + (inline ? A : (L - (A + D)) / 2 + A);
    x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000';
    for (const [b, col] of layers) { x.shadowColor = col; x.shadowBlur = b; x.fillText(txt, bx, by); }
    x.shadowColor = 'transparent'; x.globalCompositeOperation = 'destination-out'; x.fillText(txt, bx, by); // keep only the glow: the live text sits on top
  }
  host.dataset.gk = key; host.classList.add('gb'); dirty = true;
};
let glowRO = null;
const bakeGlows = async () => {
  try { await document.fonts.ready; } catch (e) { /* draw with what is there */ }
  for (const [sel, layers] of GLOWS) for (const host of document.querySelectorAll(sel)) { host._gl = layers; bakeOne(host, layers); }
  if (!glowRO && 'ResizeObserver' in window) { // shown again, new language, new size: bake before that frame paints
    glowRO = new ResizeObserver(es => { for (const e of es) if (e.target._gl) bakeOne(e.target, e.target._gl); });
    for (const [sel] of GLOWS) document.querySelectorAll(sel).forEach(h => glowRO.observe(h));
  }
};

/* ---------- v18: a gate of light between stations ---------- */
const portal = $('.portal'); let portalI = portal && portal.firstElementChild, ringAcInit = '';
// the ring, drawn once per accent into an image (the same stops as the CSS gradient on .portal i; "transparent" is the
// accent at alpha 0, so the canvas blends as CSS does, in premultiplied space)
// v20: kept as the canvas itself (no PNG encode, which cost ~300 ms on a phone at each new colour), and drawn
// for every colour while the page is idle, so a flight never waits for one
const ringCv = {};
const ringImg = ac => {
  if (ringCv[ac]) return ringCv[ac];
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), r = N / 2;
  cv.className = 'portal__img'; cv.setAttribute('aria-hidden', 'true');
  const k = new THREE.Color(ac).convertLinearToSRGB(), rgba = a => `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${a})`;
  let g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, rgba(.09)); g.addColorStop(.78, rgba(0)); x.fillStyle = g; x.fillRect(0, 0, N, N);
  g = x.createRadialGradient(r, r, 0, r, r, r); [[.8, 0], [.86, .22], [.905, 1], [.925, .4], [1, 0]].forEach(([p, a]) => g.addColorStop(p, rgba(a)));
  x.fillStyle = g; x.fillRect(0, 0, N, N);
  return (ringCv[ac] = cv);
};
if (portalI && !RM) { const first = ringImg(ST.find(s => s.proj).ac); portalI.replaceWith(first); portalI = first; ringAcInit = ST.find(s => s.proj).ac;
  addEventListener('load', () => { const todo = [...new Set(ST.map(s => s.ac).filter(Boolean))]; const step = d => { if (LITE) return; /* v23: light mode has no light gate, so no rings to draw */ const ac = todo.shift(); if (!ac) return; ringImg(ac); (window.requestIdleCallback || setTimeout)(step, { timeout: 3000 }); }; step(); }); }
let ringAc = ringAcInit;
let lastPortal = '';
const setPortal = (o, sc, ac) => {
  if (!portalI) return;
  const key = o ? o.toFixed(3) + '|' + sc.toFixed(3) + '|' + ac : '';
  if (key === lastPortal) return; lastPortal = key;
  portalI.style.opacity = o; portalI.style.visibility = o ? '' : 'hidden';
  if (o) { if (ac !== ringAc) { ringAc = ac; const n = ringImg(ac); n.style.opacity = o; portalI.replaceWith(n); portalI = n; } portalI.style.transform = `scale(${sc.toFixed(4)})`; }
};

/* ---------- v18: the main screen comes alive when the camera stops at a project ---------- */
const w3d = $('#w3d');
// a real mouse on a big screen only: phones and tablets (also in "desktop site" mode) keep the still screenshot,
// because an iframe inside a 3D transform is not reliably painted by their compositors
const TOUCH = navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const LIVE = !RM && CFG.live !== false && !TOUCH && matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1000px)').matches;
const mains = {}; (gl ? panels3.filter(S => !S.pn) : screens).forEach(b => { const k = gl ? b.k : b.dataset.k; if (!mains[k]) mains[k] = b; });
let live = null, liveT = 0;
const ids = b => gl ? b : { k: b.dataset.k, vi: +b.dataset.vi, si: +b.dataset.si };
const liveSrc = b => {
  const { k, vi, si } = ids(b), v = P[k] && P[k].views[vi], sc = v && v.s[si];
  if (!sc || v.dev !== 'desk') return '';
  const [f, h] = sc[0].split('#'); return v.base + f + '.html' + (h ? '#' + h : '');
};
const appDrawn = f => { // same-origin snapshot: has the page laid out real content?
  try { const d = f.contentDocument, bd = d && d.body; return !!bd && d.readyState !== 'loading' && bd.children.length > 0 && bd.scrollHeight > 100; }
  catch (e) { return true; }
};
const v3 = new THREE.Vector3();
const placed = (S, el) => { // does the CSS3D copy cover the WebGL screen on the page?
  const r = el.getBoundingClientRect(), vr = view.getBoundingClientRect(); if (r.width < 40 || r.height < 30) return false;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; S.o.updateMatrixWorld();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    v3.set(sx * S.w / 2, sy * S.h / 2, 0).applyMatrix4(S.o.matrixWorld).project(cam);
    const px = vr.left + (v3.x + 1) / 2 * vr.width, py = vr.top + (1 - v3.y) / 2 * vr.height;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  const tol = Math.max(24, (x1 - x0) * .08);
  return Math.abs(r.left - x0) < tol && Math.abs(r.right - x1) < tol && Math.abs(r.top - y0) < tol && Math.abs(r.bottom - y1) < tol;
};
const dropLive = () => {
  if (!live) return; const { b, f, o } = live; live = null;
  f.classList.remove('on');
  if (gl) { b.live = false; glScr.fade(b, false); setTimeout(() => { cssScene.remove(o); if (!live) w3d.classList.remove('is-under'); }, 900); } // removing the object takes its element out of the DOM
  else { b.classList.remove('is-live'); setTimeout(() => f.remove(), 900); }
};
const goLive = id => {
  const b = mains[id]; if (!LIVE || !b || (live && live.b === b)) return;
  dropLive(); const src = liveSrc(b); if (!src) return;
  const f = document.createElement('iframe');
  f.className = 'scr__live'; f.tabIndex = -1; f.title = ''; f.setAttribute('aria-hidden', 'true');
  // the WebGL screen only opens its window once the app has drawn something and its DOM copy sits where the screen is;
  // otherwise the still screenshot stays (never a dark hole)
  const noBars = () => { try { const d = f.contentDocument, st = d.createElement('style'); st.textContent = 'html{scrollbar-width:none}::-webkit-scrollbar{display:none}'; d.head.appendChild(st); } catch (e) { /* other origin */ } };
  const reveal = () => { if (!(live && live.f === f)) return; noBars(); if (live.o) live.o.element.style.visibility = ''; f.classList.add('on'); if (gl) { b.live = true; w3d.classList.add('is-under'); glScr.fade(b, true); } else b.classList.add('is-live'); };
  const check = (n = 0) => { if (!(live && live.f === f)) return;
    if (appDrawn(f) && (!gl || placed(b, live.o.element))) return reveal();
    if (n < 12) setTimeout(() => check(n + 1), 250); else dropLive(); };
  f.addEventListener('load', () => setTimeout(check, 450), { once: true });
  let o = null;
  if (gl) { // the app sits exactly over its WebGL screen; only this one element is DOM in 3D
    const wrap = document.createElement('div'); wrap.className = 'scr-live';
    wrap.style.cssText = `width:${b.w}px;height:${b.h}px;background:#fff url("${FILE(`img/shots/${b.img}.webp`)}") center top/cover no-repeat;visibility:hidden`; // the screenshot under the app; shown only once verified
    wrap.appendChild(f); o = new CSS3DObject(wrap); o.position.copy(b.o.position); o.rotation.copy(b.o.rotation); cssScene.add(o);
  } else b.querySelector('.scr__in').appendChild(f);
  // the app is parsed once the browser is idle, not in the frames that land the camera
  const go = () => { if (live && live.f === f) f.src = src; };
  live = { b, f, o }; (window.requestIdleCallback || setTimeout)(go, { timeout: 600 });
};

/* ---------- v19: the screens, drawn by WebGL ----------
   17 DOM screens in CSS 3D meant 17 big composited layers, each re-rasterised (with a 200px box-shadow blur)
   whenever its scale changed, i.e. on every frame of a flight. Here they are textured quads in the same WebGL
   canvas as the dust: the image is uploaded once, and moving the camera only changes a matrix.
   Each piece keeps its CSS look: rounded corners and rings by a signed distance, the coloured box-shadow as an
   exact gaussian of a rectangle (σ = blur/2, as CSS specifies), captions and numbers drawn from the real fonts. */
const glScr = gl ? (() => {
  const c = gl.ctx;
  const vs = gl.head + `in vec2 aP; uniform mat4 uMV, uPr; uniform vec2 uOff, uHQ; uniform float uSc; out vec2 vL;
    void main(){ vL = aP * uHQ; gl_Position = uPr * uMV * vec4((uOff + vL) * uSc, 0., 1.); }`;
  const fs = gl.head + `uniform int uM; uniform vec2 uHalf; uniform float uR, uA, uSig, uRingW, uHasT, uBias;
    uniform vec4 uC, uC2, uC3, uRing, uIn, uUV; uniform sampler2D uT; in vec2 vL; layout(location = 0) out highp vec4 o;
    float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    float erf(float x){ float s = sign(x), a = abs(x), t = 1. / (1. + .3275911 * a);
      return s * (1. - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * exp(-a * a)); }
    void main(){
      vec2 uv = vec2(vL.x / (2. * uHalf.x) + .5, .5 - vL.y / (2. * uHalf.y));
      if (uM == 0) { float k = .70710678 / uSig;
        float ax = .5 * (erf((vL.x + uHalf.x) * k) - erf((vL.x - uHalf.x) * k)), ay = .5 * (erf((vL.y + uHalf.y) * k) - erf((vL.y - uHalf.y) * k));
        o = uC * ax * ay * uA; return; }
      if (uM == 2) { vec3 t = texture(uT, uv, uBias).rgb; o = (uC * t.r + uC2 * t.g + uC3 * t.b) * uA; return; }
      float d = sdRR(vL, uHalf, uR), aa = max(fwidth(d), 1e-3), cov = clamp(.5 - d / aa, 0., 1.);
      vec4 f = uHasT > .5 ? vec4(texture(uT, mix(uUV.xy, uUV.zw, uv)).rgb, 1.) : uC;
      if (uIn.a > 0.) { float band = 1. - clamp(.5 - (d + 2.) / aa, 0., 1.); f = mix(f, uIn + f * (1. - uIn.a), band); }
      float ring = uRingW > 0. ? clamp(.5 - (d - uRingW) / aa, 0., 1.) * (1. - cov) : 0.;
      o = (f * cov + uRing * ring) * uA; }`;
  const sh = (t, src) => { const x = c.createShader(t); c.shaderSource(x, src); c.compileShader(x); return x; };
  // compiled in the background (KHR_parallel_shader_compile): asking for the link status at once would block the
  // main thread until the driver is done, which measured 0.8 s while the page loads
  const prog = c.createProgram(); c.attachShader(prog, sh(c.VERTEX_SHADER, vs)); c.attachShader(prog, sh(c.FRAGMENT_SHADER, fs)); c.linkProgram(prog);
  const PSC = c.getExtension('KHR_parallel_shader_compile'); let state = 0; // 0 compiling, 1 ready, -1 failed
  const t0 = performance.now();
  const ready = () => {
    if (state) return state > 0;
    if (PSC && !c.getProgramParameter(prog, PSC.COMPLETION_STATUS_KHR)) return false;
    if (!PSC && performance.now() - t0 < 1500) return false; // without the extension, wait for a quiet moment
    if (!c.getProgramParameter(prog, c.LINK_STATUS)) { console.warn(c.getProgramInfoLog(prog)); state = -1; return false; }
    state = 1; init(); return true;
  };
  const U = {}; let vao = null;
  const init = () => { ['uMV', 'uPr', 'uOff', 'uHQ', 'uSc', 'uM', 'uHalf', 'uR', 'uA', 'uSig', 'uRingW', 'uHasT', 'uBias', 'uC', 'uC2', 'uC3', 'uRing', 'uIn', 'uUV', 'uT'].forEach(n => { U[n] = c.getUniformLocation(prog, n); });
  vao = c.createVertexArray(); c.bindVertexArray(vao);
  const vb = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, vb); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), c.STATIC_DRAW);
  const aP = c.getAttribLocation(prog, 'aP'); c.enableVertexAttribArray(aP); c.vertexAttribPointer(aP, 2, c.FLOAT, false, 0, 0); c.bindVertexArray(null); };
  const AN = c.getExtension('EXT_texture_filter_anisotropic'), ANmax = AN ? Math.min(8, c.getParameter(AN.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;
  const tex = (src, w, h) => { // immutable storage, one upload, mipmaps for the long views
    const t = c.createTexture(); c.bindTexture(c.TEXTURE_2D, t);
    c.texStorage2D(c.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, c.RGBA8, w, h);
    c.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false);
    c.texSubImage2D(c.TEXTURE_2D, 0, 0, 0, c.RGBA, c.UNSIGNED_BYTE, src); c.generateMipmap(c.TEXTURE_2D);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR_MIPMAP_LINEAR); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MAG_FILTER, c.LINEAR);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE);
    if (AN) c.texParameterf(c.TEXTURE_2D, AN.TEXTURE_MAX_ANISOTROPY_EXT, ANmax);
    c.bindTexture(c.TEXTURE_2D, null); return t;
  };
  const col = (v, a = 1) => { const k = new THREE.Color(v).convertLinearToSRGB(); return [k.r * a, k.g * a, k.b * a, a]; }; // premultiplied sRGB (THREE.Color stores linear)
  const BG = { desk: col('#090b10'), crop: col('#090b10'), phone: col('#0b0d13') }, PIN = col('#ffffff', .07), RING0 = col('#ffffff', .08);
  const LBL0 = col('#eef1f4', .72), LBL1 = col('#ffffff'), CAPBG = col('#05070d', .74);
  const mixv = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

  // ---- images: fetched and decoded off the main thread, uploaded one per frame ----
  const queue = [], MOBILE = innerWidth < 760;
  const decode = async url => {
    const blob = await (await fetch(url)).blob();
    if (window.createImageBitmap) {
      try { const bm = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'default' });
        if (!LITE || bm.width < 700) return bm; // v23: light mode uploads big screens at half size (4x less to copy)
        const sm = await createImageBitmap(bm, { resizeWidth: bm.width >> 1, resizeHeight: bm.height >> 1, resizeQuality: 'medium', premultiplyAlpha: 'none' }); bm.close(); return sm; } catch (e) { /* fall through */ }
    }
    const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); return im;
  };
  const load = S => {
    if (S.st) return; S.st = 1;
    decode(FILE(`img/shots/${S.img}.webp`)).then(bm => { queue.push([S, bm]); dirty = true; }).catch(() => { S.st = 0; });
  };
  const cover = (S, iw, ih) => { // object-fit: cover; object-position: top
    const [bw, bh] = S.dev === 'phone' ? [S.w - 32, S.h - 32] : [S.w, S.h], k = Math.max(bw / iw, bh / ih);
    const u = bw / (iw * k), v = bh / (ih * k); S.uv = [(1 - u) / 2, 0, (1 + u) / 2, v];
  };
  const pump = () => { // one upload a frame keeps each frame's GPU copy small
    const it = queue.shift(); if (!it) return;
    const [S, bm] = it, w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight;
    S.tex = tex(bm, w, h); cover(S, w, h); if (bm.close) bm.close(); dirty = true;
  };

  // ---- captions and project numbers: drawn from a hidden DOM copy, so fonts, sizes and RTL match ----
  // one texture per label; its channels hold the coverage of the number (r), the label (g) and the LIVE tag (b),
  // so colours, hover and the pulse are uniforms, not redraws
  const probe = document.createElement('div'); probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;contain:layout'; view.appendChild(probe);
  const CS = 1.5; // texture px per CSS px
  const fontOf = cs => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const ink = (x, el, ox, oy, rgb) => { // draw el's text where the browser laid it out
    const cs = getComputedStyle(el), txt = el.textContent; if (!txt.trim()) return;
    x.font = fontOf(cs); try { x.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch (e) { /* older canvas */ }
    x.direction = cs.direction; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = rgb;
    const m = x.measureText(txt), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent, L = parseFloat(cs.lineHeight) || (A + D);
    x.fillText(txt, ox + el.offsetWidth / 2, oy + (L - (A + D)) / 2 + A);
  };
  const plate = (w, h, k = CS) => { const cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
    const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = 'lighter'; x.scale(k, k); return [cv, x]; };
  let capRun = 0;
  const captions = async () => {
    const run = ++capRun;
    try { await document.fonts.ready; } catch (e) { /* draw with what is there */ }
    if (run !== capRun) return;
    for (const S of panels3) {
      if (S.cap) { c.deleteTexture(S.cap.t); S.cap = null; }
      if (S.pn) {
        probe.innerHTML = `<div class="w3 w3--pn" style="position:absolute">${S.txt}</div>`;
        const el = probe.firstChild, w = el.offsetWidth, h = el.offsetHeight; if (!w) continue;
        const [cv, x] = plate(w, h, .4); ink(x, el, 0, 0, '#f00'); // 2600px type at 9%: never over ~900 device px tall on screen
        S.cap = { t: tex(cv, cv.width, cv.height), x: 0, y: 0, w, h, c: col(S.ac, .09) };
        continue;
      }
      probe.innerHTML = `<div class="scr scr--${S.dev}" style="position:absolute;width:${S.w}px;height:${S.h}px;--cac:${S.ac}"><span class="scr__cap"><b>${String(S.j + 1).padStart(2, '0')}</b><span>${scrLabel(S.k, S.vi, S.si)}</span><i class="scr__tag">● LIVE</i></span></div>`;
      const cap = probe.querySelector('.scr__cap'), [b, sp, tg] = cap.children, w = cap.offsetWidth, h = cap.offsetHeight;
      const [cv, x] = plate(w, h); ink(x, b, b.offsetLeft, b.offsetTop, '#f00'); ink(x, sp, sp.offsetLeft, sp.offsetTop, '#0f0'); ink(x, tg, tg.offsetLeft, tg.offsetTop, '#00f');
      // the label's box, in the screen's own space (centre origin, y up)
      S.cap = { t: tex(cv, cv.width, cv.height), x: cap.offsetLeft + w / 2 - S.w / 2, y: -(cap.offsetTop + h / 2 - S.h / 2), w, h };
      // a dark plate behind the label, so it stays legible when another screen sits behind it; without the LIVE tag
      // it hugs the number and the name only
      const box = els => { const l = Math.min(...els.map(e => e.offsetLeft)), r = Math.max(...els.map(e => e.offsetLeft + e.offsetWidth)); return { x: cap.offsetLeft + (l + r) / 2 - S.w / 2, w: r - l }; };
      S.cap.p0 = box([b, sp]); S.cap.p1 = box([b, sp, tg]);
    }
    probe.innerHTML = ''; dirty = true;
  };

  // ---- hover: the same transitions as the CSS (.6s cubic-bezier(.2,.7,.1,1) for the screen, .3s ease for the label) ----
  const bez = (x1, y1, x2, y2) => t => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    let s = t; for (let i = 0; i < 8; i++) { const e = ((ax * s + bx) * s + cx) * s - t, d = (3 * ax * s + 2 * bx) * s + cx; if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; s = clamp(s - e / d); }
    return ((ay * s + by) * s + cy) * s;
  };
  const E6 = bez(.2, .7, .1, 1), E3 = bez(.25, .1, .25, 1), EIO = bez(.42, 0, .58, 1);
  const tw = (from, to, dur, e) => ({ from, to, t0: performance.now(), dur, e });
  const tv = (k, now) => { if (!k) return 0; const p = clamp((now - k.t0) / k.dur); return k.from + (k.to - k.from) * k.e(p); };
  let hovered = null;
  const setHover = S => {
    if (S === hovered) return; const now = performance.now();
    for (const X of [hovered, S]) if (X) { const on = X === S; X.hv = tw(tv(X.hv, now), on ? 1 : 0, 600, E6); X.hc = tw(tv(X.hc, now), on ? 1 : 0, 300, E3); }
    hovered = S; view.classList.toggle('is-hover', !!S); dirty = true;
  };
  const busy = now => panels3.some(S => [S.hv, S.hc, S.lk].some(k => k && now - k.t0 < k.dur));

  // ---- picking: the pointer's ray against each visible screen (and its label) ----
  const ray = new THREE.Vector3(), org = new THREE.Vector3(), inv = new THREE.Matrix4(), lo = new THREE.Vector3(), ld = new THREE.Vector3();
  const pick = (cx, cy) => {
    const r = view.getBoundingClientRect(); if (!r.width) return null;
    ray.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height * 2 - 1), .5).unproject(cam).sub(cam.position).normalize();
    let best = null, bt = Infinity;
    for (const S of panels3) {
      if (S.pn || S.q < .05) continue;
      S.o.updateMatrixWorld(); inv.copy(S.o.matrixWorld).invert();
      lo.copy(cam.position).applyMatrix4(inv); ld.copy(ray).transformDirection(inv); if (Math.abs(ld.z) < 1e-6) continue;
      const t = -lo.z / ld.z; if (t <= 0 || t >= bt) continue;
      const px = lo.x + ld.x * t, py = lo.y + ld.y * t;
      const inScr = Math.abs(px) <= S.w / 2 && Math.abs(py) <= S.h / 2;
      const inCap = S.cap && Math.abs(px - S.cap.x) <= S.cap.w / 2 && Math.abs(py - S.cap.y) <= S.cap.h / 2;
      if (inScr || inCap) { best = S; bt = t; }
    }
    return best;
  };

  // ---- drawing ----
  const mv = new THREE.Matrix4(), m16 = new Float32Array(16), p16 = new Float32Array(16), cp = new THREE.Vector3(), fw = new THREE.Vector3();
  const quad = (m, o) => { // o: uniforms for one rounded / blurred / textured quad
    c.uniform1i(U.uM, m); c.uniform2f(U.uOff, o.ox || 0, o.oy || 0); c.uniform2f(U.uHQ, o.qx, o.qy); c.uniform2f(U.uHalf, o.hx, o.hy);
    c.uniform1f(U.uSc, o.sc || 1); c.uniform1f(U.uA, o.a); c.drawArrays(c.TRIANGLE_STRIP, 0, 4);
  };
  const draw = camera => {
    const now = performance.now(), list = panels3.filter(S => S.q > 0);
    if (!list.length || !ready()) return;
    camera.getWorldDirection(fw);
    for (const S of list) S.dd = cp.copy(S.o.position).sub(camera.position).dot(fw); // depth along the view axis
    list.sort((a, b) => b.dd - a.dd); // far to near, as the browser stacked the 3D planes
    c.disable(c.DEPTH_TEST); c.enable(c.BLEND); c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
    c.useProgram(prog); c.bindVertexArray(vao); c.activeTexture(c.TEXTURE0); c.uniform1i(U.uT, 0);
    p16.set(camera.projectionMatrix.elements); c.uniformMatrix4fv(U.uPr, false, p16);
    const pulse = (() => { const p = (now / 2400) % 1; return p < .5 ? 1 - .55 * EIO(p * 2) : .45 + .55 * EIO(p * 2 - 1); })();
    for (const S of list) {
      S.o.updateMatrixWorld(); mv.multiplyMatrices(camera.matrixWorldInverse, S.o.matrixWorld); m16.set(mv.elements); c.uniformMatrix4fv(U.uMV, false, m16);
      const a = S.q;
      if (S.pn) {
        if (!S.cap) continue; c.bindTexture(c.TEXTURE_2D, S.cap.t); c.uniform1f(U.uBias, 0);
        c.uniform4fv(U.uC, S.cap.c); c.uniform4f(U.uC2, 0, 0, 0, 0); c.uniform4f(U.uC3, 0, 0, 0, 0);
        quad(2, { qx: S.cap.w / 2, qy: S.cap.h / 2, hx: S.cap.w / 2, hy: S.cap.h / 2, a }); continue;
      }
      const h = tv(S.hv, now), hc = tv(S.hc, now), sc = 1 + .04 * h, AC = S.acc || (S.acc = col(S.ac));
      const phone = S.dev === 'phone', ih = phone ? [S.w / 2 - 16, S.h / 2 - 16] : [S.w / 2, S.h / 2], ir = phone ? 52 : 26;
      c.uniform1f(U.uHasT, 0); c.uniform1f(U.uRingW, 0); c.uniform4f(U.uIn, 0, 0, 0, 0); c.uniform4f(U.uRing, 0, 0, 0, 0);
      if (phone) { // the body: dark glass with a hairline inset ring
        c.uniform4fv(U.uC, BG.phone); c.uniform4fv(U.uIn, PIN); c.uniform1f(U.uR, 66);
        quad(1, { qx: S.w / 2 + 2, qy: S.h / 2 + 2, hx: S.w / 2, hy: S.h / 2, a });
        c.uniform4f(U.uIn, 0, 0, 0, 0);
      }
      { // box-shadow: 0 90px 200px -60px accent 65%  →  hover 0 120px 240px -50px accent 85%
        const sig = (200 + 40 * h) / 2, sp = -60 + 10 * h, gx = ih[0] + sp, gy = ih[1] + sp;
        c.uniform4fv(U.uC, AC.map(v => v * (.65 + .2 * h))); c.uniform1f(U.uSig, sig);
        quad(0, { oy: -(90 + 30 * h), qx: gx + 3 * sig, qy: gy + 3 * sig, hx: gx, hy: gy, a, sc });
      }
      { // the screen: image clipped to its radius, ring 2px white 8%  →  hover 5px accent
        c.uniform4fv(U.uC, BG[S.dev]); c.uniform1f(U.uR, ir);
        if (S.tex) { c.bindTexture(c.TEXTURE_2D, S.tex); c.uniform1f(U.uHasT, 1); c.uniform4fv(U.uUV, S.uv); c.uniform1f(U.uBias, 0); }
        c.uniform1f(U.uRingW, 2 + 3 * h); c.uniform4fv(U.uRing, mixv(RING0, AC, h));
        quad(1, { qx: ih[0] + 7, qy: ih[1] + 7, hx: ih[0], hy: ih[1], a, sc });
        c.uniform1f(U.uHasT, 0); c.uniform1f(U.uRingW, 0);
      }
      const hk = S.lk ? tv(S.lk, now) : 0;
      if (hk > 0) { // the live app sits under this canvas: open a window onto it, in front of everything behind it
        c.blendFunc(c.ZERO, c.ONE_MINUS_SRC_ALPHA); c.uniform4f(U.uC, 0, 0, 0, hk); c.uniform1f(U.uR, ir);
        quad(1, { qx: ih[0] + 2, qy: ih[1] + 2, hx: ih[0], hy: ih[1], a: 1, sc });
        c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
      }
      if (S.cap) { // the label: number in the accent, text 72% → white on hover, LIVE pulsing
        const pl = S.live ? S.cap.p1 : S.cap.p0, ph = S.cap.h / 2 + 14;
        c.uniform4fv(U.uC, CAPBG); c.uniform1f(U.uR, ph); c.uniform4f(U.uIn, 0, 0, 0, 0);
        quad(1, { ox: pl.x, oy: S.cap.y, qx: pl.w / 2 + 30, qy: ph + 2, hx: pl.w / 2 + 28, hy: ph, a });
        c.bindTexture(c.TEXTURE_2D, S.cap.t); c.uniform1f(U.uBias, -.5);
        c.uniform4fv(U.uC, AC); c.uniform4fv(U.uC2, mixv(LBL0, LBL1, hc)); // colour transitions run in premultiplied space
        c.uniform4fv(U.uC3, S.live ? AC.map(v => v * pulse) : [0, 0, 0, 0]);
        quad(2, { ox: S.cap.x, oy: S.cap.y, qx: S.cap.w / 2, qy: S.cap.h / 2, hx: S.cap.w / 2, hy: S.cap.h / 2, a });
      }
    }
    c.bindVertexArray(null); c.bindTexture(c.TEXTURE_2D, null); c.disable(c.BLEND);
  };
  gl.after = draw;
  captions(); addEventListener('langchange', captions);
  return { load, pump, pick, setHover, busy, captions, fade: (S, on) => { const now = performance.now(); S.lk = tw(tv(S.lk, now), on ? 1 : 0, 900, E6); dirty = true; }, anyLive: () => panels3.some(S => S.live) };
})() : null;

let lastAc = '';
const setAc = v => { if (v === lastAc) return; lastAc = v; view.style.setProperty('--wac', v); if (uni) uni.uC.value.set(v || AMBER); };
function frame(t) {
  requestAnimationFrame(frame);
  const wt = wTop - scrollY;
  if (wt + wH < 0 || wt > innerHeight || html.classList.contains('has-full') || html.classList.contains('has-case')) return; // v23: a case file covers the whole screen
  if (gl && gl.tune) gl.tune(t, calm);
  target = progress();
  if (nameCloud && formReady) {
    const fin = RM ? 1 : easeOut(clamp((performance.now() - formT0 - 250) / 2600));
    const fo = clamp(cur * TOTAL / (ST[1].c * .45)), f = fin * (1 - fo * fo * (3 - 2 * fo));
    if (fin < 1 || f !== nameCloud.form) dirty = true;
    nameCloud.form = f;
  }
  if (glScr) { glScr.pump(); if (glScr.busy(performance.now())) dirty = true; } // the LIVE pulse rides the 30 fps calm frames
  // calm: once the camera has stopped (under 1/50 px of travel) nothing in the 3D layer changes, so skip it,
  // and draw the slow dust (under 0.2 px a frame) at 30 fps instead of 60
  const still = Math.abs(target - cur) * TOTAL < 0.02 && Math.abs(tmx - mx) < 2e-4 && Math.abs(tmy - my) < 2e-4;
  calm = still && !dirty ? calm + 1 : 0; dirty = false;
  // v20: the speed of the flight, smoothed; the dust swells and brightens with it, like stars at speed
  if (uni && !RM) { const v = clamp(Math.abs(target - cur) * TOTAL / .35) * Math.max(0, num(CFG.warp, 1)); uni.uV.value += (v - uni.uV.value) * .08; if (uni.uV.value < .002) uni.uV.value = 0; else dirty = true; }
  cur += (target - cur) * (RM ? 1 : clamp(num(CFG.ease, .09), .02, .5));
  mx += (tmx - mx) * 0.05; my += (tmy - my) * 0.05;
  if (calm > 3) { if (gl && calm % 2 === 0 && !LITE) { uni.uT.value = t / 1000; gl.render(cam); } return; }

  const x = cur * TOTAL;
  let i = ST.length - 1; while (i > 0 && ST[i].c > x) i--;
  const u = clamp((x - ST[i].c) / ST[i].w);
  let p, l, roll = 0, k = 1;
  if (i > 0 && u < TRAVEL) {
    k = ease(u / TRAVEL);
    const a = dolly(poses[i - 1], 1), b = dolly(poses[i], 0), arc = Math.sin(Math.PI * k), side = i % 2 ? 1 : -1;
    p = a.p.clone().lerp(b.p, k); l = a.l.clone().lerp(b.l, k);
    if (!RM) { p.x += arc * 900 * side; p.y += arc * 260; l.x += arc * 300 * side; roll = arc * 0.06 * side; }
    colA.set(ST[i - 1].bg); colB.set(ST[i].bg); col.copy(colA).lerp(colB, k);
    setActive(k < .35 ? ST[i - 1].id : k > .8 ? ST[i].id : '');
    setAc(k < .5 ? ST[i - 1].ac : ST[i].ac);
    if (!RM && CFG.portal !== false && !LITE) setPortal(Math.pow(Math.sin(Math.PI * k), .8) * .85, .04 + Math.pow(k, 2.2) * 1.35, ST[i].ac);
  } else {
    const h = i > 0 ? (u - TRAVEL) / (1 - TRAVEL) : u;
    ({ p, l } = dolly(poses[i], h)); col.set(ST[i].bg);
    setActive(ST[i].id); setAc(ST[i].ac); setPortal(0);
  }
  if (!RM && !mobile) { const k = num(CFG.parallax, 1); p.x += mx * 160 * k; p.y -= my * 90 * k; l.x += mx * 50 * k; l.y -= my * 30 * k; }
  else if (!RM && gyro) { const k = num(CFG.tilt, 1); p.x += mx * 260 * k; p.y -= my * 150 * k; l.x += mx * 70 * k; l.y -= my * 40 * k; }
  cam.position.copy(p); cam.up.set(Math.sin(roll), Math.cos(roll), 0); cam.lookAt(l);

  const bg = '#' + col.getHexString(); if (bg !== lastBg) { view.style.backgroundColor = bg; lastBg = bg; }

  // only what is in front of the camera, and fade with distance
  for (const ob of objs) {
    const dz = cam.position.z - ob.o.position.z;
    if (ob.gl) {
      if (dz < 22000 && !ob.gl.pn) glScr.load(ob.gl);
      const far = 9500; ob.gl.q = Math.round(clamp((dz - 250) / 900) * clamp((far - dz) / (far * .45)) * 50) / 50;
      continue;
    }
    if (ob.lazy === undefined) ob.lazy = ob.el.querySelector ? ob.el.querySelector('img[data-src]') : null;
    if (ob.lazy && !ob.lazy.hasAttribute('data-src')) ob.lazy = null;
    if (ob.lazy && dz < 22000) { ob.lazy.src = ob.lazy.dataset.src; ob.lazy.removeAttribute('data-src'); ob.lazy = null; }
    const far = ob.base ? 9500 : 5200, op = clamp((dz - 250) / 900) * clamp((far - dz) / (far * .45));
    const q = Math.round(op * 50) / 50;
    if (q !== ob.op) { ob.op = q; ob.el.style.opacity = q; ob.o.visible = q > 0; }
  }
  if (glScr) {
    if (ptrMoved || !still) { ptrMoved = false; glScr.setHover(ptr && !html.classList.contains('has-full') ? glScr.pick(ptr[0], ptr[1]) : null); }
    if (live && live.o) { // the live app rides on its WebGL screen
      const S = live.b, sc = 1 + .04 * (S.hv ? clamp(S.hv.from + (S.hv.to - S.hv.from) * clamp((performance.now() - S.hv.t0) / S.hv.dur)) : 0);
      live.o.position.copy(S.o.position); live.o.rotation.copy(S.o.rotation); live.o.scale.setScalar(sc);
      live.o.visible = S.q > 0; if (live.q !== S.q) { live.q = S.q; live.o.element.style.opacity = S.q; }
    }
  }
  css.render(cssScene, cam);
  if (gl) {
    uni.uT.value = t / 1000;
    gl.render(cam);
  }
}

/* ---------- station track ---------- */
const TR = [['f0', 'باختصار', 'In short'], ...PJ.map(k => [k, P[k].ar, P[k].en]), ['end', 'التواصل', 'Contact']];
const drawTrack = () => {
  track.innerHTML = TR.map(([s, a, e], n) => `<button type="button" data-s="${s}" style="--cac:${ST.find(x => x.id === s).ac}"><span class="mono">${String(n).padStart(2, '0')}</span><b>${en() ? e : a}</b></button>`).join('');
  $$('button', track).forEach(b => b.setAttribute('aria-current', b.dataset.s === active || (b.dataset.s === 'f0' && /^f\d$/.test(active))));
};
const goto = id => {
  const s = ST.find(x => x.id === id); if (!s) return;
  const top = world.getBoundingClientRect().top + scrollY, span = world.offsetHeight - innerHeight;
  const y = top + (s.c + s.w * (TRAVEL + 0.08)) / TOTAL * span;
  (typeof lenis !== 'undefined' && lenis) ? lenis.scrollTo(y, { duration: 2.2 }) : scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
};
track.addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) goto(b.dataset.s); });
addEventListener('world:goto', e => goto(e.detail));
drawTrack();
addEventListener('langchange', () => { drawTrack(); layout(); });

layout(); addEventListener('resize', layout);
// the display face is wider than the fallback: frame the type again once it has loaded
Promise.all([document.fonts.load('600 100px Alexandria', 'ريان فلفلان 1447'), document.fonts.ready]).then(() => { layout(); measure(); }).catch(() => {});
css.render(cssScene, cam); // every object is still visible here, so all are put in the DOM once, in creation order (their stacking order)
html.classList.add('has-world');
requestAnimationFrame(frame);
// once the page is idle, fetch every remaining screen, nearest station first, so none can appear before its image
const preload = () => glScr ? panels3.forEach(S => S.pn || glScr.load(S)) : objs.map(ob => ob.el.querySelector && ob.el.querySelector('img[data-src]')).filter(Boolean)
  .forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
addEventListener('load', () => (window.requestIdleCallback || setTimeout)(preload, { timeout: 2500 }));
