'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pack, normalizeFormat, truncateText, FORMATS } = require('../src/pack');
const { makeRepo, cleanup, demoFiles, GITHUB_TOKEN, STRIPE_KEY } = require('./helpers');

test('normalizeFormat accepts names and aliases', () => {
  assert.equal(normalizeFormat('md'), 'markdown');
  assert.equal(normalizeFormat('MARKDOWN'), 'markdown');
  assert.equal(normalizeFormat('xml'), 'xml');
  assert.equal(normalizeFormat('txt'), 'plain');
  assert.equal(normalizeFormat(undefined), 'markdown');
  assert.throws(() => normalizeFormat('yaml'), /Unknown format/);
  assert.deepEqual(FORMATS, ['markdown', 'xml', 'plain', 'json']);
});

test('unlimited pack includes every eligible file and skips noise', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { text, result } = pack({ root: dir });
    assert.equal(result.stats.packedFiles, 7);
    assert.equal(result.stats.scannedFiles, 7);
    const packed = result.allFiles.map((f) => f.path);
    assert.ok(packed.includes('README.md'));
    assert.ok(packed.includes('src/payment.js'));
    assert.ok(packed.includes('.env.example'));
    for (const bad of ['node_modules/junk/index.js', '.env', 'secret.txt', 'logo.gif']) {
      assert.ok(!packed.includes(bad), `should skip ${bad}`);
    }
    assert.ok(text.startsWith(`# lunarpack context — ${path.basename(dir)}\n\n> 7 files · `));
    assert.ok(text.includes('## `src/payment.js`'));
    assert.equal(result.stats.omitted, 0);
    assert.equal(result.stats.budget, 0);
  } finally {
    cleanup(dir);
  }
});

test('secrets are redacted by default and the raw values never appear', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { text, result } = pack({ root: dir });
    assert.ok(!text.includes(STRIPE_KEY));
    assert.ok(!text.includes('hunter2hunter2hunter2'));
    assert.ok(!text.includes(GITHUB_TOKEN));
    assert.ok(!text.includes('supersecretpassword'));
    assert.ok(text.includes('[REDACTED:stripe-key]'));
    assert.ok(text.includes('[REDACTED:secret-assignment]'));
    assert.equal(result.stats.redacted, 2);
    const payment = result.files.find((f) => f.path === 'src/payment.js');
    assert.deepEqual(payment.redacted, { 'stripe-key': 1, 'secret-assignment': 1 });
    // Harmless code stays intact.
    assert.ok(text.includes('const token = getToken();'));
  } finally {
    cleanup(dir);
  }
});

test('redact:false leaves values intact', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { text, result } = pack({ root: dir, redact: false });
    assert.ok(text.includes(STRIPE_KEY));
    assert.equal(result.stats.redacted, 0);
    const payment = result.files.find((f) => f.path === 'src/payment.js');
    assert.equal(payment.redacted, null);
  } finally {
    cleanup(dir);
  }
});

test('focus ranks the most relevant file first', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { result } = pack({ root: dir, focus: 'payment retry' });
    assert.equal(result.files[0].path, 'src/payment.js');
    assert.equal(result.allFiles[0].path, 'src/payment.js');
    assert.equal(result.focus, 'payment retry');
    for (let i = 1; i < result.allFiles.length; i++) {
      assert.ok(result.allFiles[i - 1].score >= result.allFiles[i].score);
    }
  } finally {
    cleanup(dir);
  }
});

test('budget is respected and files are omitted, never overflowing', () => {
  const dir = makeRepo(demoFiles());
  try {
    for (const budget of [300, 450, 700, 1200]) {
      const { result } = pack({ root: dir, budget });
      assert.ok(result.stats.totalTokens <= budget, `total ${result.stats.totalTokens} must fit budget ${budget}`);
      assert.ok(result.stats.packedFiles >= 1, `at least one file should be packed for budget ${budget}`);
      assert.equal(result.stats.packedFiles + result.stats.omitted, result.stats.scannedFiles);
      assert.equal(result.allFiles.filter((f) => f.packed).length, result.stats.packedFiles);
      for (const omitted of result.omitted) {
        assert.equal(omitted.reason, 'budget');
        assert.equal(result.allFiles.find((f) => f.path === omitted.path).packed, false);
      }
    }
  } finally {
    cleanup(dir);
  }
});

test('a small budget uses leftover space for smaller lower-ranked files', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { result } = pack({ root: dir, budget: 700 });
    assert.ok(result.stats.packedFiles >= 3);
    assert.ok(result.stats.totalTokens <= 700);
  } finally {
    cleanup(dir);
  }
});

test('a budget too small for the top file truncates it instead of returning nothing', () => {
  const dir = makeRepo({ 'big.txt': 'line of text in a single large file\n'.repeat(300) });
  try {
    const { text, result } = pack({ root: dir, budget: 400 });
    assert.equal(result.stats.packedFiles, 1);
    assert.equal(result.files[0].truncated, true);
    assert.equal(result.stats.truncated, 1);
    assert.ok(text.includes('[lunarpack: truncated, ~'));
    assert.ok(result.stats.totalTokens <= 400);
    assert.equal(result.omitted.length, 0);
  } finally {
    cleanup(dir);
  }
});

test('truncateText prefers a line boundary', () => {
  const text = 'aaaa\nbbbb\ncccc\ndddd\n';
  const cut = truncateText(text, 11);
  assert.ok(cut.text.length <= 11);
  assert.ok(!cut.text.endsWith('\n'));
  assert.ok(cut.removed > 0);
  const noCut = truncateText(text, 1000);
  assert.equal(noCut.text, text);
  assert.equal(noCut.removed, 0);
});

test('selectedPaths whitelist packs only those files', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { result } = pack({ root: dir, selectedPaths: ['src/greet.js', 'README.md'] });
    assert.deepEqual(result.files.map((f) => f.path).sort(), ['README.md', 'src/greet.js']);
    assert.equal(result.stats.packedFiles, 2);
    assert.equal(result.stats.omitted, 0);
    for (const file of result.allFiles) {
      if (file.path === 'src/greet.js' || file.path === 'README.md') {
        assert.equal(file.reason, 'packed');
      } else {
        assert.equal(file.reason, 'deselected');
        assert.equal(file.packed, false);
      }
    }
  } finally {
    cleanup(dir);
  }
});

test('selectedPaths cannot escape the repository', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { result } = pack({ root: dir, selectedPaths: ['../../etc/passwd', 'src/greet.js'] });
    assert.deepEqual(result.files.map((f) => f.path), ['src/greet.js']);
    assert.equal(result.stats.packedFiles, 1);
  } finally {
    cleanup(dir);
  }
});

test('whitelist still respects the budget', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { result } = pack({ root: dir, budget: 150, selectedPaths: ['README.md', 'src/payment.js'] });
    assert.equal(result.stats.packedFiles, 1);
    assert.equal(result.files[0].path, 'README.md');
    assert.equal(result.omitted.length, 1);
    assert.equal(result.omitted[0].path, 'src/payment.js');
    assert.ok(result.stats.totalTokens <= 150);
  } finally {
    cleanup(dir);
  }
});

test('output formats render from the same selection', () => {
  const dir = makeRepo(demoFiles());
  try {
    const xml = pack({ root: dir, format: 'xml', budget: 3000 });
    assert.ok(xml.text.startsWith('<lunarpack root='));
    assert.ok(xml.text.trimEnd().endsWith('</lunarpack>'));
    assert.ok(xml.result.stats.totalTokens <= 3000);

    const plain = pack({ root: dir, format: 'plain', budget: 3000 });
    assert.ok(plain.text.startsWith('LUNARPACK CONTEXT — '));
    assert.ok(plain.text.includes('===== FILE: '));

    const json = pack({ root: dir, format: 'json', budget: 3000 });
    const parsed = JSON.parse(json.text);
    assert.ok(Array.isArray(parsed.files));
    assert.ok(parsed.files.length >= 1);
    assert.ok(parsed.files.every((f) => typeof f.content === 'string'));
    assert.ok(!json.text.includes(STRIPE_KEY));
  } finally {
    cleanup(dir);
  }
});

test('formats are stable across budget enforcement', () => {
  const dir = makeRepo(demoFiles());
  try {
    for (const format of ['markdown', 'xml', 'plain', 'json']) {
      const { result } = pack({ root: dir, format, budget: 500 });
      assert.ok(result.stats.totalTokens <= 500, `${format}: ${result.stats.totalTokens} > 500`);
    }
  } finally {
    cleanup(dir);
  }
});

test('config file sets defaults and explicit options win', () => {
  const dir = makeRepo(demoFiles({
    '.lunarpack.json': JSON.stringify({ budget: 600, focus: 'payment', format: 'plain', redact: false }),
  }));
  try {
    const fromConfig = pack({ root: dir });
    assert.equal(fromConfig.result.format, 'plain');
    assert.equal(fromConfig.result.budget, 600);
    assert.equal(fromConfig.result.focus, 'payment');
    assert.equal(fromConfig.result.redact, false);
    assert.ok(fromConfig.result.stats.totalTokens <= 600);
    assert.ok(fromConfig.text.includes(STRIPE_KEY));

    const overridden = pack({ root: dir, format: 'xml', budget: 5000, redact: true });
    assert.equal(overridden.result.format, 'xml');
    assert.equal(overridden.result.budget, 5000);
    assert.ok(!overridden.text.includes(STRIPE_KEY));
  } finally {
    cleanup(dir);
  }
});

test('config:false ignores .lunarpack.json', () => {
  const dir = makeRepo(demoFiles({ '.lunarpack.json': '{"format":"xml"}' }));
  try {
    const { result } = pack({ root: dir, config: false });
    assert.equal(result.format, 'markdown');
  } finally {
    cleanup(dir);
  }
});

test('invalid config fails with a clear message', () => {
  const dir = makeRepo(demoFiles({ '.lunarpack.json': '{ not json' }));
  try {
    assert.throws(() => pack({ root: dir }), /Invalid \.lunarpack\.json/);
  } finally {
    cleanup(dir);
  }
});

test('bad budget and bad directory produce errors', () => {
  const dir = makeRepo(demoFiles());
  try {
    assert.throws(() => pack({ root: dir, budget: 'lots' }), /Invalid budget/);
    assert.throws(() => pack({ root: path.join(dir, 'nope') }), /Path not found/);
    assert.throws(() => pack({ root: path.join(dir, 'README.md') }), /Not a directory/);
  } finally {
    cleanup(dir);
  }
});

test('maxFileBytes skips large files', () => {
  const dir = makeRepo({ 'small.txt': 'ok\n', 'big.txt': 'x'.repeat(4000) });
  try {
    const { result } = pack({ root: dir, maxFileBytes: 500 });
    assert.deepEqual(result.allFiles.map((f) => f.path), ['small.txt']);
    assert.equal(result.skipped.tooLarge, 1);
  } finally {
    cleanup(dir);
  }
});

test('packing the same repo twice is byte-identical', () => {
  const dir = makeRepo(demoFiles());
  try {
    const a = pack({ root: dir, focus: 'payment', budget: 600 });
    const b = pack({ root: dir, focus: 'payment', budget: 600 });
    assert.equal(a.text, b.text);
    assert.deepEqual(a.result.allFiles, b.result.allFiles);
    assert.deepEqual(a.result.omitted, b.result.omitted);
    assert.equal(a.result.bytes, b.result.bytes);
  } finally {
    cleanup(dir);
  }
});

test('gitignore:false adds ignored files back (still redacted)', () => {
  const dir = makeRepo(demoFiles());
  try {
    const { text, result } = pack({ root: dir, gitignore: false });
    assert.equal(result.stats.scannedFiles, 8);
    assert.ok(result.allFiles.some((f) => f.path === 'secret.txt'));
    assert.ok(!text.includes(GITHUB_TOKEN));
    assert.ok(text.includes('[REDACTED:github-token]'));
  } finally {
    cleanup(dir);
  }
});

test('empty repository produces a valid empty document', () => {
  const dir = makeRepo({});
  try {
    const { text, result } = pack({ root: dir });
    assert.equal(result.stats.packedFiles, 0);
    assert.equal(result.stats.scannedFiles, 0);
    assert.ok(text.startsWith('# lunarpack context — '));
    assert.ok(text.includes('(empty)'));
  } finally {
    cleanup(dir);
  }
});

test('CRLF and BOM files are normalized safely', () => {
  const dir = makeRepo({ 'note.txt': '\uFEFFhello\r\nworld\r\n' });
  try {
    const { text } = pack({ root: dir });
    assert.ok(text.includes('hello\r\nworld') || text.includes('hello\nworld'));
    assert.ok(!text.includes('\uFEFF'));
  } finally {
    cleanup(dir);
  }
});
