'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer, normalizePackInput } = require('../src/server');
const { makeRepo, cleanup, demoFiles, STRIPE_KEY } = require('./helpers');

async function withServer(root, fn) {
  const server = createServer({ root });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base, server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function postPack(base, body, raw) {
  return fetch(`${base}/api/pack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw !== undefined ? raw : JSON.stringify(body),
  });
}

test('serves the playground page and assets', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const page = await fetch(`${base}/`);
      assert.equal(page.status, 200);
      assert.match(page.headers.get('content-type'), /text\/html/);
      const html = await page.text();
      assert.ok(html.includes('lunarpack'));
      assert.ok(html.includes('id="preview"'));
      assert.ok(html.includes('/app.js'));

      const css = await fetch(`${base}/style.css`);
      assert.equal(css.status, 200);
      assert.match(css.headers.get('content-type'), /text\/css/);
      assert.ok((await css.text()).includes('--violet'));

      const js = await fetch(`${base}/app.js`);
      assert.equal(js.status, 200);
      assert.ok((await js.text()).includes('/api/pack'));

      const missing = await fetch(`${base}/nope.txt`);
      assert.equal(missing.status, 404);
    });
  } finally {
    cleanup(dir);
  }
});

test('GET /api/info returns defaults and budget presets', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const res = await fetch(`${base}/api/info`);
      assert.equal(res.status, 200);
      const info = await res.json();
      assert.equal(info.name, 'lunarpack');
      assert.equal(info.defaults.budget, 32000);
      assert.equal(info.defaults.format, 'markdown');
      assert.equal(info.defaults.redact, true);
      assert.deepEqual(info.formats, ['markdown', 'xml', 'plain', 'json']);
      assert.ok(info.budgetPresets.includes(32000));
      assert.equal(info.root, require('node:path').basename(dir));
    });
  } finally {
    cleanup(dir);
  }
});

test('HEAD requests return headers without a body', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const res = await fetch(`${base}/`, { method: 'HEAD' });
      assert.equal(res.status, 200);
      assert.ok(Number(res.headers.get('content-length')) > 100);
      assert.equal(await res.text(), '');
    });
  } finally {
    cleanup(dir);
  }
});

test('POST /api/pack packs with defaults and strips file contents from metadata', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const res = await postPack(base, {});
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('x-lunarpack-files'), '7');
      const payload = await res.json();
      assert.ok(payload.text.startsWith('# lunarpack context — '));
      assert.ok(!payload.text.includes(STRIPE_KEY));
      assert.equal(payload.result.stats.packedFiles, 7);
      assert.equal(payload.result.stats.redacted, 2);
      assert.equal(payload.result.files.length, 7);
      for (const file of payload.result.files) {
        assert.equal(file.content, undefined);
        assert.equal(typeof file.path, 'string');
        assert.equal(typeof file.packed, 'boolean');
        assert.ok('reason' in file);
      }
      assert.equal(Number(res.headers.get('x-lunarpack-tokens')), payload.result.stats.totalTokens);
      assert.ok(payload.result.stats.totalTokens <= 32000);
    });
  } finally {
    cleanup(dir);
  }
});

test('POST /api/pack applies focus, budget, format and redact', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const res = await postPack(base, { focus: 'payment retry', budget: '600', format: 'xml', redact: true });
      assert.equal(res.status, 200);
      const payload = await res.json();
      assert.equal(payload.result.format, 'xml');
      assert.equal(payload.result.budget, 600);
      assert.equal(payload.result.focus, 'payment retry');
      assert.ok(payload.result.stats.totalTokens <= 600);
      assert.equal(payload.result.files[0].path, 'src/payment.js');
      assert.ok(payload.text.startsWith('<lunarpack '));

      const noRedact = await postPack(base, { redact: false, budget: 5000 });
      const plain = await noRedact.json();
      assert.ok(plain.text.includes(STRIPE_KEY));
    });
  } finally {
    cleanup(dir);
  }
});

test('POST /api/pack include whitelist marks other files as deselected', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const res = await postPack(base, { include: ['src/greet.js'] });
      assert.equal(res.status, 200);
      const payload = await res.json();
      assert.equal(payload.result.stats.packedFiles, 1);
      const packed = payload.result.files.filter((f) => f.packed).map((f) => f.path);
      assert.deepEqual(packed, ['src/greet.js']);
      assert.ok(payload.result.files.filter((f) => !f.packed).every((f) => f.reason === 'deselected'));

      const traversal = await postPack(base, { include: ['../../etc/passwd', 'src/greet.js'] });
      const safe = await traversal.json();
      assert.deepEqual(safe.result.files.filter((f) => f.packed).map((f) => f.path), ['src/greet.js']);
    });
  } finally {
    cleanup(dir);
  }
});

test('POST /api/pack validates input', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const badJson = await postPack(base, null, '{not json');
      assert.equal(badJson.status, 400);
      assert.match((await badJson.json()).error, /valid JSON/);

      const badBudget = await postPack(base, { budget: 'lots' });
      assert.equal(badBudget.status, 400);

      const badFormat = await postPack(base, { format: 'yaml' });
      assert.equal(badFormat.status, 400);

      const longFocus = await postPack(base, { focus: 'x'.repeat(501) });
      assert.equal(longFocus.status, 400);

      const badInclude = await postPack(base, { include: 'src/a.js' });
      assert.equal(badInclude.status, 400);

      const emptyBody = await postPack(base, null, '');
      assert.equal(emptyBody.status, 200);
    });
  } finally {
    cleanup(dir);
  }
});

test('unknown routes and methods are rejected cleanly', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const unknown = await fetch(`${base}/api/unknown`);
      assert.equal(unknown.status, 404);
      const postUnknown = await fetch(`${base}/api/unknown`, { method: 'POST', body: '{}' });
      assert.equal(postUnknown.status, 404);
      const put = await fetch(`${base}/api/pack`, { method: 'PUT', body: '{}' });
      assert.equal(put.status, 405);
      assert.equal(put.headers.get('allow'), 'GET, HEAD, POST');
      const getPack = await fetch(`${base}/api/pack`);
      assert.equal(getPack.status, 404);
    });
  } finally {
    cleanup(dir);
  }
});

test('normalizePackInput defaults and strict types', () => {
  assert.deepEqual(normalizePackInput(undefined), { focus: '', budget: 32000, format: 'markdown', redact: true, include: null });
  assert.deepEqual(normalizePackInput({ budget: 0, redact: false, include: [] }), { focus: '', budget: 0, format: 'markdown', redact: false, include: [] });
  assert.throws(() => normalizePackInput({ budget: 'nope' }), /budget must be/);
  assert.throws(() => normalizePackInput({ format: 'docx' }), /Unknown format/);
  assert.throws(() => normalizePackInput({ include: 5 }), /include must be an array/);
});

test('concurrent pack requests stay independent', async () => {
  const dir = makeRepo(demoFiles());
  try {
    await withServer(dir, async (base) => {
      const [a, b] = await Promise.all([
        postPack(base, { focus: 'greet', budget: 300 }),
        postPack(base, { focus: 'payment', budget: 600, format: 'plain' }),
      ]);
      const [pa, pb] = await Promise.all([a.json(), b.json()]);
      assert.equal(pa.result.focus, 'greet');
      assert.ok(pa.result.stats.totalTokens <= 300);
      assert.equal(pb.result.focus, 'payment');
      assert.equal(pb.result.format, 'plain');
      assert.ok(pb.result.stats.totalTokens <= 600);
    });
  } finally {
    cleanup(dir);
  }
});
