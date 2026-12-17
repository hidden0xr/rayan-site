// Shared helpers for the site's tiny CMS.
// Storage: Vercel Blob. Every publish writes an immutable version:
//   site/v/<ts>/manifest.json  = { ts, msg, source, files: { "<site path>": "<blob url>" } }
// "source" is the clean index.html (relative paths); the page function renders it with the overridden files.
// Uploaded files live at site/u/<random>-<name> and never change, so they can be cached for ever.
// Locally (tests) BLOB_MOCK_DIR replaces Vercel Blob with a folder.
const crypto = require('crypto');
const {withResume}=require('./_resume');
const fs = require('fs');
const path = require('path');

const MOCK = process.env.BLOB_MOCK_DIR;
// Preview must not read or write the production Blob namespace.
const PREVIEW = process.env.VERCEL_ENV === 'preview';
const TOKEN = PREVIEW ? process.env.PREVIEW_BLOB_READ_WRITE_TOKEN : process.env.BLOB_READ_WRITE_TOKEN;
const namespace = PREVIEW ? 'studio-preview/' + crypto.createHash('sha256').update(process.env.VERCEL_GIT_COMMIT_REF || 'preview').digest('hex').slice(0,16) + '/' : '';
const previewReady = !PREVIEW || !!TOKEN || !!MOCK;
const storagePath = p => namespace + p;
let blob = null;
const B = () => blob || (blob = require('@vercel/blob'));

const store = {
  async put(pathname, body, { contentType, random = false, maxAge } = {}) {
    if (MOCK) {
      const name = random ? pathname.replace(/([^/]+)$/, crypto.randomBytes(6).toString('hex') + '-$1') : pathname;
      const f = path.join(MOCK, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body);
      return { url: (process.env.BLOB_MOCK_URL || 'http://localhost:8830/') + name, pathname: name };
    }
    if (!previewReady) throw new Error('Preview Blob storage is not configured');
    return B().put(storagePath(pathname), body, { access: 'public', token: TOKEN, contentType, addRandomSuffix: random, allowOverwrite: !random, cacheControlMaxAge: maxAge || 31536000 });
  },
  async list(prefix) {
    if (MOCK) {
      const out = []; const root = path.join(MOCK, prefix);
      const walk = d => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else { const pn = path.relative(MOCK, p).split(path.sep).join('/'); out.push({ pathname: pn, url: (process.env.BLOB_MOCK_URL || 'http://localhost:8830/') + pn, uploadedAt: fs.statSync(p).mtime }); } } };
      walk(root.endsWith('/') ? root : path.dirname(root)); return out.filter(b => b.pathname.startsWith(prefix));
    }
    if (!previewReady) return [];
    const all = []; let cursor;
    do { const r = await B().list({ prefix: storagePath(prefix), token: TOKEN, cursor, limit: 1000 }); all.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor);
    return all.map(b => ({...b, pathname: b.pathname.slice(namespace.length)}));
  },
  async get(url) {
    if (MOCK) { const pn = url.replace(process.env.BLOB_MOCK_URL || 'http://localhost:8830/', ''); return fs.readFileSync(path.join(MOCK, pn), 'utf8'); }
    const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error('blob ' + r.status); return r.text();
  }
};

// ---------- versions ----------
const vKey = b => { const m = b.pathname.match(/^site\/v\/(\d+)\/manifest\.json$/); return m ? +m[1] : 0; };
async function versions() { return (await store.list('site/v/')).filter(vKey).sort((a, b) => vKey(b) - vKey(a)); }
async function current() {
  const v = await versions(); if (!v.length) return null;
  try { return JSON.parse(await store.get(v[0].url)); } catch (e) { return null; }
}
const baseSource = () => fs.readFileSync(path.join(process.cwd(), '_site.html'), 'utf8');
// A code deploy stamps _site.html with x-base-ts. A stored version older than that stamp was edited from an older page,
// so the deployed page wins; anything published from the studio afterwards wins again.
const baseTs = () => +((baseSource().match(/<meta name="x-base-ts" content="(\d+)"/) || [])[1] || 0);
const effective = m => (m && m.ts > baseTs() ? m : null);

// ---------- render: the clean source, with every overridden file pointed at its stored copy ----------
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cssFix = css => String(css).replace(/url\(\s*(['"]?)\.\.\//g, 'url($1/').replace(/<\/style/gi, '<\\/style');
const siteSource=m=>withResume(effective(m)?m.source:baseSource());
function render(m) {
  let html = siteSource(m);
  const files = (m && m.files) || {};
  // Changed stylesheets are inlined, so their relative url(../fonts/..) still resolve against this site, not the storage host.
  for (const [p, css] of Object.entries((m && m.inline) || {})) {
    const t = '<style data-file="' + p + '">' + cssFix(css) + '</style>';
    html = html.replace(new RegExp(`<link[^>]*href="${escRe(p)}"[^>]*>`), () => t);
  }
  for (const [p, url] of Object.entries(files)) {
    html = html.replace(new RegExp(`((?:src|href|data-src|poster)=")${escRe(p)}(")`, 'g'), `$1${url}$2`);
  }
  // Keep missing files out of the public UI; direct Blob downloads are opt-in by file slot.
  html=html.replace(/<a\b[^>]*data-resume-file="(ar|en)"[^>]*>/gi,(tag,lang)=>{
    const url=files['docs/resume-'+lang+'.pdf'];
    if(!url||!/^https?:\/\/[^\s"<>]+$/i.test(url))return tag.replace(/>$/,' hidden>');
    return tag.replace(/href="[^"]*"/,()=> 'href="'+url.replace(/&/g,'&amp;').replace(/"/g,'&quot;')+(url.includes('?')?'&amp;':'?')+'download=1"');
  });
  const map = `<script>window.SITE_FILES=${JSON.stringify(files).replace(/</g, '\\u003c')};</script>`;
  return html.replace(/<head>/i, '<head>\n' + map);
}

// ---------- auth: a password (env, or a changed one stored under a secret path) and signed session tokens ----------
const SECRET = (PREVIEW ? process.env.PREVIEW_SESSION_SECRET : process.env.SESSION_SECRET) || '';
const authPath = () => 'site/_auth/' + crypto.createHmac('sha256', SECRET).update('auth-file').digest('hex').slice(0, 32) + '.json';
async function passwordCheck(pw) {
  if (!SECRET || !pw) return false;
  let saved = null;
  try { const l = await store.list(authPath()); if (l.length) saved = JSON.parse(await store.get(l[0].url + (MOCK ? '' : '?t=' + Date.now()))); } catch (e) {}
  if (saved && saved.salt && saved.hash) {
    const h = crypto.scryptSync(pw, Buffer.from(saved.salt, 'hex'), 32);
    return crypto.timingSafeEqual(h, Buffer.from(saved.hash, 'hex'));
  }
  const env = (PREVIEW ? process.env.PREVIEW_ADMIN_PASSWORD : process.env.ADMIN_PASSWORD) || '';
  if (!env) return false;
  const a = crypto.createHash('sha256').update(pw).digest(), b = crypto.createHash('sha256').update(env).digest();
  return crypto.timingSafeEqual(a, b);
}
async function passwordSet(pw) {
  const salt = crypto.randomBytes(16); const hash = crypto.scryptSync(pw, salt, 32);
  await store.put(authPath(), JSON.stringify({ salt: salt.toString('hex'), hash: hash.toString('hex') }), { contentType: 'application/json', maxAge: 60 });
}
const sign = exp => exp + '.' + crypto.createHmac('sha256', SECRET).update('s' + exp).digest('base64url');
function tokenOk(t) {
  if (!SECRET || !t) return false; const [exp, mac] = String(t).split('.');
  if (!exp || !mac || +exp < Date.now()) return false;
  const good = crypto.createHmac('sha256', SECRET).update('s' + exp).digest('base64url');
  return mac.length === good.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good));
}

// ---------- tiny http helpers (plain Node, so the same code runs locally and on Vercel) ----------
const send = (res, code, body, headers = {}) => {
  res.statusCode = code;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (typeof body === 'object' && !Buffer.isBuffer(body)) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); body = JSON.stringify(body); }
  res.end(body);
};
const readBody = req => new Promise((ok, no) => {
  if (req.body !== undefined && req.body !== null && typeof req.body !== 'string' && !Buffer.isBuffer(req.body)) return ok(req.body);
  if (typeof req.body === 'string') { try { return ok(JSON.parse(req.body)); } catch (e) { return ok({}); } }
  let n = 0; const ch = [];
  req.on('data', c => { n += c.length; if (n > 4.4e6) { no(new Error('too large')); req.destroy(); } else ch.push(c); });
  req.on('end', () => { try { ok(ch.length ? JSON.parse(Buffer.concat(ch).toString('utf8')) : {}); } catch (e) { ok({}); } });
  req.on('error', no);
});

module.exports = { siteSource, previewReady, effective, cssFix, store, versions, current, render, baseSource, passwordCheck, passwordSet, sign, tokenOk, send, readBody, vKey };
