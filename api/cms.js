// The admin panel's API.  /api/cms?a=<action>
//   login     POST {password}                → {token}
//   state     GET                             → {version, source, files, versions:[{ts,msg}]}
//   upload    POST {path, b64|text, type}     → {url}      (one file, kept for ever under a random name)
//   publish   POST {source, files, msg}       → {ts}       (a new version: the page shows it within ~10 s)
//   restore   POST {ts}                       → {ts}       (publishes an old version again, as a new one)
//   password  POST {old, next}                → {ok}
const { effective, store, versions, current, baseSource, passwordCheck, passwordSet, sign, tokenOk, send, readBody, vKey } = require('./_lib');

const SAFE = /^[a-zA-Z0-9][a-zA-Z0-9._\-/]{0,180}$/;
const auth = req => tokenOk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
const fail = new Map(); // ip -> [count, until]

module.exports = async (req, res) => {
  const a = new URL(req.url, 'http://x').searchParams.get('a');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (process.env.VERCEL_ENV === 'preview' && !process.env.BLOB_MOCK_DIR) {
      return send(res, 503, { error: 'CMS unavailable on this preview' });
    }
    if (a === 'login' && req.method === 'POST') {
      const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', f = fail.get(ip) || [0, 0];
      if (f[1] > Date.now()) return send(res, 429, { error: 'محاولات كثيرة، جرّب بعد دقيقة' });
      const { password } = await readBody(req);
      if (!(await passwordCheck(password))) {
        f[0]++; if (f[0] >= 5) { f[0] = 0; f[1] = Date.now() + 60000; } fail.set(ip, f);
        await new Promise(r => setTimeout(r, 700)); return send(res, 401, { error: 'كلمة المرور غير صحيحة' });
      }
      fail.delete(ip);
      return send(res, 200, { token: sign(Date.now() + 30 * 864e5) });
    }
    if (a === 'health') return send(res, 200, { ok: true });
    if (!auth(req)) return send(res, 401, { error: 'سجّل دخول' });

    if (a === 'state') {
      const v = await versions(), m = await current();
      return send(res, 200, {
        version: m ? m.ts : 0, source: effective(m) ? m.source : baseSource(), files: (m && m.files) || {},
        versions: await Promise.all(v.slice(0, 30).map(async b => { try { const j = JSON.parse(await store.get(b.url)); return { ts: j.ts, msg: j.msg || '', n: Object.keys(j.files || {}).length }; } catch (e) { return { ts: vKey(b), msg: '' }; } }))
      });
    }
    if (a === 'upload' && req.method === 'POST') {
      const { path: p, b64, text, type } = await readBody(req);
      if (!p || !SAFE.test(p) || p.includes('..')) return send(res, 400, { error: 'مسار غير صالح' });
      const body = b64 != null ? Buffer.from(b64, 'base64') : Buffer.from(String(text || ''), 'utf8');
      if (body.length > 4e6) return send(res, 413, { error: 'الملف كبير (الحد 4MB)' });
      const r = await store.put('site/u/' + p.split('/').pop(), body, { contentType: type || 'application/octet-stream', random: true });
      return send(res, 200, { url: r.url });
    }
    if (a === 'publish' && req.method === 'POST') {
      const { source, files, msg } = await readBody(req);
      if (typeof source !== 'string' || source.length < 200 || !/<html/i.test(source)) return send(res, 400, { error: 'الصفحة غير صالحة' });
      if (files != null && (typeof files !== 'object' || Array.isArray(files))) {
        return send(res, 400, { error: 'Invalid file map' });
      }
      const entries = Object.entries(files || {});
      const previous = entries.length ? await current() : null;
      const uploaded = entries.length ? new Set((await store.list('site/u/')).map(blob => blob.url)) : new Set();
      const clean = {};
      const inline = {};
      for (const [p, u] of entries) {
        if (!SAFE.test(p) || p.includes('..') || typeof u !== 'string') {
          return send(res, 400, { error: 'Invalid file path or URL' });
        }
        const historical = previous?.files?.[p] === u;
        if (!historical && !uploaded.has(u)) {
          return send(res, 400, { error: 'Select a previously uploaded file' });
        }
        clean[p] = u;
        if (!/\.css$/i.test(p)) continue;
        if (historical && Object.hasOwn(previous.inline || {}, p)) inline[p] = previous.inline[p];
        else if (uploaded.has(u)) inline[p] = await store.get(u);
      }
      const ts = Date.now();
      await store.put(`site/v/${ts}/manifest.json`, JSON.stringify({ ts, msg: String(msg || '').slice(0, 200), source, files: clean, inline }), { contentType: 'application/json' });
      return send(res, 200, { ts });
    }
    if (a === 'restore' && req.method === 'POST') {
      const { ts } = await readBody(req);
      const b = (await versions()).find(x => vKey(x) === +ts); if (!b) return send(res, 404, { error: 'النسخة غير موجودة' });
      const j = JSON.parse(await store.get(b.url)); const now = Date.now();
      await store.put(`site/v/${now}/manifest.json`, JSON.stringify({ ...j, ts: now, msg: 'استرجاع نسخة ' + new Date(+ts).toISOString().slice(0, 16).replace('T', ' ') }), { contentType: 'application/json' });
      return send(res, 200, { ts: now });
    }
    if (a === 'password' && req.method === 'POST') {
      const { old, next } = await readBody(req);
      if (!(await passwordCheck(old))) return send(res, 401, { error: 'كلمة المرور الحالية غير صحيحة' });
      if (!next || String(next).length < 10) return send(res, 400, { error: 'الجديدة لازم ١٠ أحرف أو أكثر' });
      await passwordSet(String(next)); return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'unknown' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'خطأ في الخادم' });
  }
};
