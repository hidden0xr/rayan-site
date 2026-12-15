import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mock = await mkdtemp(join(tmpdir(), 'portfolio-cms-'));
process.env.BLOB_MOCK_DIR = mock;
process.env.SESSION_SECRET = 'test-session-secret-local-use-only';
process.env.ADMIN_PASSWORD = 'local-test-password';
delete process.env.BLOB_READ_WRITE_TOKEN;

try {
  const { default: cms } = await import('../api/cms.js');
  const { default: page } = await import('../api/page.js');
  let token;
  async function invoke(handler, url, body) {
    let status;
    let payload;
    await handler({
      url,
      method: body === undefined ? 'GET' : 'POST',
      headers: token ? { authorization: 'Bearer ' + token } : {},
      body
    }, {
      set statusCode(value) { status = value; },
      setHeader() {},
      end(value) { payload = value; }
    });
    return { status, payload };
  }
  async function request(action, body, expected = 200) {
    const { status, payload } = await invoke(cms, '/api/cms?a=' + action, body);
    assert.equal(status, expected);
    return JSON.parse(payload);
  }
  async function renderedPage() {
    const { status, payload } = await invoke(page, '/');
    assert.equal(status, 200);
    return payload;
  }
  await request('state', undefined, 401);
  assert.deepEqual(await request('health'), { ok: true });
  ({ token } = await request('login', { password: 'local-test-password' }));
  const initial = await request('state');
  assert.match(initial.source, /id="ledger"/);
  assert.match(initial.source, /data-en="Evidence opened"/);
  const { url } = await request('upload', { path: 'css/site.css', text: 'body{--local-proof:1}', type: 'text/css' });
  const source = initial.source.replace('</body>', '<p>local CMS version</p></body>');
  const publish = await request('publish', { source, files: { 'css/site.css': url } });
  assert.ok(publish.ts);
  const rendered = await renderedPage();
  assert.match(rendered, /local CMS version/);
  assert.match(rendered, /--local-proof:1/);
  await request('publish', { source, files: { 'css/site.css': 'https://example.invalid/unregistered.css' } }, 400);
  assert.equal((await request('state')).version, publish.ts);
  await new Promise(resolve => setTimeout(resolve, 5));
  await request('publish', { source: initial.source, files: {} });
  assert.doesNotMatch(await renderedPage(), /local CMS version/);
  await new Promise(resolve => setTimeout(resolve, 5));
  await request('restore', { ts: publish.ts });
  assert.match(await renderedPage(), /local CMS version/);
  process.env.VERCEL_ENV = 'preview';
  delete process.env.BLOB_MOCK_DIR;
  await request('state', undefined, 503);
  assert.doesNotMatch(await renderedPage(), /local CMS version/);
  console.log('CMS: auth, upload, publish, CSS, rejection and restore passed with mock Blob.');
} finally { await rm(mock, { recursive: true, force: true }); }
