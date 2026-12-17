// The admin panel's API.  /api/cms?a=<action>
//   login     POST {password}                → {token}
//   state     GET                             → {version, source, files, versions:[{ts,msg}]}
//   upload    POST {path, b64|text, type}     → {url}      (one file, kept for ever under a random name)
//   publish   POST {source, files, msg}       → {ts}       (a new version: the page shows it within ~10 s)
//   restore   POST {ts}                       → {ts}       (publishes an old version again, as a new one)
//   password  POST {old, next}                → {ok}
const { previewReady, effective, store, versions, current, baseSource, passwordCheck, passwordSet, sign, tokenOk, send, readBody, vKey } = require('./_lib');

const shotJobs=require('./_shots');
const SAFE = /^[a-zA-Z0-9][a-zA-Z0-9._\-/]{0,180}$/;
const auth = req => tokenOk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
const fail = new Map(); // ip -> [count, until]

module.exports = async (req, res) => {
  const a = new URL(req.url, 'http://x').searchParams.get('a');
  res.setHeader('Cache-Control', 'no-store');
  try {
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
    if (a === 'health') { const v = await versions(); return send(res, 200, { ok: true, versions: v.length, configured: !!process.env.ADMIN_PASSWORD && !!process.env.SESSION_SECRET }); }
    if(a==='refresh' && (req.method==='GET'||req.method==='POST')){
      if(!shotJobs.authorized(req))return send(res,401,{error:'Unauthorized refresh'});
      if(!previewReady||!process.env.BROWSERLESS_TOKEN)return send(res,503,{error:'Capture storage or provider is not configured'});
      return send(res,200,await shotJobs.refresh());
    }
    if (!auth(req)) return send(res, 401, { error: 'سجّل دخول' });

    if (a === 'state') {
      const v = await versions(), m = await shotJobs.withShots(await current());
      return send(res, 200, {
        version: m ? m.ts : 0, source: effective(m) ? m.source : baseSource(), files: (m && m.files) || {},
        versions: await Promise.all(v.slice(0, 30).map(async b => { try { const j = JSON.parse(await store.get(b.url)); return { ts: j.ts, msg: j.msg || '', n: Object.keys(j.files || {}).length }; } catch (e) { return { ts: vKey(b), msg: '' }; } }))
      });
    }
    if (a === 'translate' && req.method === 'POST') {
      const {text, source, target} = await readBody(req);
      if (!['ar','en'].includes(source) || !['ar','en'].includes(target) || source===target || typeof text!=='string' || text.length>12000)
        return send(res,400,{error:'Invalid translation request'});
      const key=process.env.STUDIO_TRANSLATION_API_KEY;
      if(!key)return send(res,503,{error:'Hosted translation is not configured'});
      try{
        const r=await fetch('https://translation.googleapis.com/language/translate/v2?key='+encodeURIComponent(key),{
          method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
          body:JSON.stringify({q:text,source,target,format:'text'})
        });
        if(!r.ok)return send(res,502,{error:'Translation service returned an error'});
        const value=(await r.json())?.data?.translations?.[0]?.translatedText;
        if(typeof value!=='string'||(text.trim()&&!value.trim()))return send(res,502,{error:'Translation service returned no text'});
        return send(res,200,{text:value});
      }catch{return send(res,502,{error:'Translation service unavailable'});}
    }
    if (a === 'capture' && req.method === 'POST') {
      const {url, device} = await readBody(req);
      const token = process.env.BROWSERLESS_TOKEN;
      if (!token) return send(res, 503, {error:'Screenshot provider is not configured'});
      let target;
      try { target = new URL(url); } catch { return send(res,400,{error:'Invalid HTTPS URL'}); }
      const allowed = (process.env.CAPTURE_ALLOWED_HOSTS || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
      if (target.protocol !== 'https:' || target.username || target.password || target.port || !allowed.includes(target.hostname) ||
          !/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(target.hostname)) return send(res,403,{error:'Project host is not approved for screenshots'});
      const viewport = device === 'phone' ? {width:390,height:844,deviceScaleFactor:1} : {width:1440,height:900,deviceScaleFactor:1};
      let response;
      try {
        response = await fetch('https://production-sfo.browserless.io/screenshot?token='+encodeURIComponent(token), {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(18000),
          body:JSON.stringify({url:target.href, viewport, options:{type:'jpeg',quality:78},gotoOptions:{waitUntil:'domcontentloaded'}})
        });
      } catch { return send(res,502,{error:'Screenshot service did not respond'}); }
      if(!response.ok || !/^image\/jpeg/i.test(response.headers.get('content-type')||'')) { await response.body?.cancel(); return send(res,502,{error:'Screenshot service could not capture this page'}); }
      const reader=response.body.getReader();const parts=[];let size=0;
      while(true){ const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2200000){await reader.cancel();return send(res,413,{error:'Screenshot too large'});}parts.push(Buffer.from(value));}
      const buffer=Buffer.concat(parts);
      if(buffer[0]!==255 || buffer[1]!==216)return send(res,502,{error:'Invalid screenshot'});
      return send(res,200,{b64:buffer.toString('base64')});
    }
    if (!previewReady && ['upload','publish','restore','password'].includes(a)) return send(res,503,{error:'Isolated preview storage is not configured'});

    if (a === 'upload' && req.method === 'POST') {
      const { path: p, b64, text, type } = await readBody(req);
      if (!p || !SAFE.test(p) || p.includes('..')) return send(res, 400, { error: 'مسار غير صالح' });
      const body = b64 != null ? Buffer.from(b64, 'base64') : Buffer.from(String(text || ''), 'utf8');
      if (body.length > 4e6) return send(res, 413, { error: 'الملف كبير (الحد 4MB)' });
      if(p.startsWith('docs/') && (!/^docs\/[a-z0-9-]+\.pdf$/i.test(p)||type!=='application/pdf'||body.length>2500000||body.subarray(0,5).toString()!=='%PDF-')) return send(res,400,{error:'Only valid PDF documents up to 2.5 MB are allowed'});
      const r = await store.put('site/u/' + p.split('/').pop(), body, { contentType: type || 'application/octet-stream', random: true });
      return send(res, 200, { url: r.url });
    }
    if (a === 'publish' && req.method === 'POST') {
      const { source, files, msg, expectedVersion, capturePlan } = await readBody(req);
      if (expectedVersion !== undefined) {
        const latest = await current();
        if (+expectedVersion !== (latest?.ts || 0)) return send(res,409,{error:'A newer version exists. Reload Studio before publishing.'});
      }
      if (typeof source !== 'string' || source.length < 200 || !/<html/i.test(source)) return send(res, 400, { error: 'الصفحة غير صالحة' });
      const clean = {};
      for (const [p, u] of Object.entries(files || {})) if (SAFE.test(p) && /^https?:\/\//.test(u)) clean[p] = u;
      const inline = {};
      for (const [p, u] of Object.entries(clean)) if (/\.css$/i.test(p)) { try { inline[p] = await store.get(u); } catch (e) {} }
      const ts = Date.now();
      await store.put(`site/v/${ts}/manifest.json`, JSON.stringify({ ts, msg: String(msg || '').slice(0, 200), source, files: clean, inline, capturePlan: shotJobs.cleanPlan(capturePlan) }), { contentType: 'application/json' });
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
    return send(res, 500, { error: 'خطأ في الخادم: ' + (e.message || e) });
  }
};
