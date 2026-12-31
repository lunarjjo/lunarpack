'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { makeRepo, cleanup, demoFiles, STRIPE_KEY } = require('./helpers');

const BIN = path.join(__dirname, '..', 'bin', 'lunarpack.js');

function run(args, cwd) {
  const res = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 30000,
  });
  if (res.error) throw res.error;
  return res;
}

test('--help and --version', () => {
  const res = run(['--help']);
  assert.equal(res.status, 0);
  assert.ok(res.stdout.includes('USAGE'));
  assert.ok(res.stdout.includes('lunarpack serve'));
  assert.ok(res.stdout.includes('--budget'));

  const ver = run(['--version']);
  assert.equal(ver.status, 0);
  assert.match(ver.stdout.trim(), /^lunarpack \d+\.\d+\.\d+$/);

  const short = run(['-v']);
  assert.equal(short.stdout, ver.stdout);
});

test('default pack prints a clean markdown context to stdout', () => {
  const dir = makeRepo(demoFiles());
  try {
    const res = run(['.'], dir);
    assert.equal(res.status, 0);
    assert.equal(res.stderr, '');
    assert.ok(res.stdout.startsWith(`# lunarpack context — ${path.basename(dir)}\n\n> 7 files · `));
    assert.ok(res.stdout.includes('## `src/payment.js`'));
    assert.ok(res.stdout.includes('[REDACTED:stripe-key]'));
    assert.ok(!res.stdout.includes(STRIPE_KEY));
  } finally {
    cleanup(dir);
  }
});

test('--list shows the ranked files and packed markers', () => {
  const dir = makeRepo(demoFiles());
  try {
    const res = run(['.', '--focus', 'payment', '--budget', '400', '--list'], dir);
    assert.equal(res.status, 0);
    const lines = res.stdout.trim().split('\n');
    assert.equal(lines[0].slice(0, 3), '[x]');
    assert.ok(lines[0].includes('src/payment.js'));
    assert.ok(lines[0].includes('score'));
    assert.match(lines[lines.length - 1], /files packed · ~.* tokens · budget 400 · .*focus "payment"/);
  } finally {
    cleanup(dir);
  }
});

test('--tree prints only the tree', () => {
  const dir = makeRepo(demoFiles());
  try {
    const res = run(['.', '--tree'], dir);
    assert.equal(res.status, 0);
    assert.equal(res.stdout, [
      'src/',
      '  greet.js',
      '  payment.js',
      '  payment.test.js',
      '.env.example',
      '.gitignore',
      'README.md',
      'package.json',
      '',
    ].join('\n'));
  } finally {
    cleanup(dir);
  }
});

test('short flags and budget suffix work', () => {
  const dir = makeRepo(demoFiles());
  try {
    const res = run(['-f', 'payment retry', '-b', '400', '-F', 'json'], dir);
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.focus, 'payment retry');
    assert.equal(parsed.budget, 400);
    assert.ok(parsed.tokens <= 400);
    assert.equal(parsed.files[0].path, 'src/payment.js');

    const unlimited = run(['-b', '0', '-F', 'plain'], dir);
    assert.equal(unlimited.status, 0);
    assert.ok(unlimited.stdout.startsWith('LUNARPACK CONTEXT — '));
  } finally {
    cleanup(dir);
  }
});

test('--out writes a file and prints a summary', () => {
  const dir = makeRepo(demoFiles());
  const outDir = makeRepo({});
  try {
    const out = path.join(outDir, 'nested', 'ctx.md');
    const res = run(['.', '--focus', 'greet', '--budget', '1k', '--out', out], dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /^Wrote /);
    assert.ok(res.stdout.includes('files'));
    assert.ok(res.stdout.includes('tokens'));
    const text = fs.readFileSync(out, 'utf8');
    assert.ok(text.startsWith('# lunarpack context — '));
    assert.ok(text.includes('## `src/greet.js`'));
  } finally {
    cleanup(dir);
    cleanup(outDir);
  }
});

test('--no-redact keeps values, default redacts them', () => {
  const dir = makeRepo(demoFiles());
  try {
    const leaked = run(['.', '--no-redact', '--budget', '3k'], dir);
    assert.equal(leaked.status, 0);
    assert.ok(leaked.stdout.includes(STRIPE_KEY));

    const safe = run(['.', '--budget', '3k'], dir);
    assert.ok(!safe.stdout.includes(STRIPE_KEY));
  } finally {
    cleanup(dir);
  }
});

test('--include and --exclude narrow the file set', () => {
  const dir = makeRepo(demoFiles());
  try {
    const only = run(['.', '-i', 'src/*.js', '--tree'], dir);
    assert.equal(only.status, 0);
    assert.ok(!only.stdout.includes('README.md'));
    assert.ok(only.stdout.includes('payment.js'));

    const excl = run(['.', '-x', 'src/*.test.js', '-x', '*.md', '--list', '--budget', '0'], dir);
    assert.equal(excl.status, 0);
    assert.ok(!excl.stdout.includes('src/payment.test.js'));
    assert.ok(!excl.stdout.includes('README.md'));
    assert.ok(excl.stdout.includes('src/payment.js'));
  } finally {
    cleanup(dir);
  }
});

test('--max-file skips large files', () => {
  const dir = makeRepo({ 'small.txt': 'ok\n', 'big.txt': 'y'.repeat(5000) });
  try {
    const res = run(['.', '--max-file', '1', '-F', 'plain'], dir);
    assert.equal(res.status, 0);
    assert.ok(res.stdout.includes('small.txt'));
    assert.ok(!res.stdout.includes('big.txt'));
  } finally {
    cleanup(dir);
  }
});

test('errors exit with the right codes and clear messages', () => {
  const dir = makeRepo(demoFiles());
  try {
    const unknown = run(['--bogus'], dir);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /Unknown option --bogus/);

    const badFormat = run(['--format', 'docx'], dir);
    assert.equal(badFormat.status, 2);
    assert.match(badFormat.stderr, /Unknown format/);

    const badBudget = run(['--budget', 'lots'], dir);
    assert.equal(badBudget.status, 2);
    assert.match(badBudget.stderr, /Invalid budget/);

    const twoPaths = run(['.', '..'], dir);
    assert.equal(twoPaths.status, 2);
    assert.match(twoPaths.stderr, /Only one path/);

    const missing = run(['does-not-exist'], dir);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /Path not found/);

    const badPort = run(['serve', '--port', 'abc'], dir);
    assert.equal(badPort.status, 2);
    assert.match(badPort.stderr, /--port/);
  } finally {
    cleanup(dir);
  }
});

test('init writes a starter config, refuses overwrite without --force', () => {
  const dir = makeRepo(demoFiles());
  try {
    const first = run(['init'], dir);
    assert.equal(first.status, 0);
    assert.match(first.stdout, /Wrote .*\.lunarpack\.json/);
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.lunarpack.json'), 'utf8'));
    assert.equal(cfg.budget, 32000);
    assert.equal(cfg.format, 'markdown');
    assert.equal(cfg.redact, true);

    const second = run(['init'], dir);
    assert.equal(second.status, 2);
    assert.match(second.stderr, /already exists/);

    const forced = run(['init', '--force'], dir);
    assert.equal(forced.status, 0);

    // The generated config is valid and drives packing (budget 32000).
    const packed = run(['.', '-F', 'json'], dir);
    assert.equal(packed.status, 0);
    const parsed = JSON.parse(packed.stdout);
    assert.equal(parsed.budget, 32000);
  } finally {
    cleanup(dir);
  }
});

test('--config and --no-config control configuration', () => {
  const dir = makeRepo(demoFiles());
  const cfgDir = makeRepo({
    'custom.json': JSON.stringify({ format: 'plain', budget: 600, focus: 'greet' }),
  });
  try {
    const explicit = run(['.', '--config', path.join(cfgDir, 'custom.json')], dir);
    assert.equal(explicit.status, 0);
    assert.ok(explicit.stdout.startsWith('LUNARPACK CONTEXT — '));
    assert.ok(explicit.stdout.indexOf('greet.js') < explicit.stdout.indexOf('payment.js'));

    fs.writeFileSync(path.join(dir, '.lunarpack.json'), '{"format":"xml"}');
    const ignored = run(['.', '--no-config', '-F', 'json'], dir);
    assert.equal(ignored.status, 0);
    assert.equal(JSON.parse(ignored.stdout).budget, null);

    const used = run(['.', '-F', 'json'], dir);
    assert.equal(used.status, 0);
    assert.equal(JSON.parse(used.stdout).budget, null); // config has no budget

    const missingCfg = run(['.', '--config', path.join(cfgDir, 'nope.json')], dir);
    assert.equal(missingCfg.status, 2);
    assert.match(missingCfg.stderr, /Cannot read config/);
  } finally {
    cleanup(dir);
    cleanup(cfgDir);
  }
});

test('closing the pipe early does not crash (EPIPE handled)', async () => {
  const dir = makeRepo(demoFiles());
  const { spawn } = require('node:child_process');
  try {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [BIN, '.', '--list'], { cwd: dir });
      let stderr = '';
      child.stderr.on('data', (d) => { stderr += d; });
      child.stdout.once('data', () => { child.stdout.destroy(); });
      child.on('error', reject);
      child.on('close', (code, signal) => resolve({ code, signal, stderr }));
      const timer = setTimeout(() => child.kill('SIGKILL'), 8000);
      timer.unref();
    });
    assert.equal(result.stderr, '');
    assert.equal(result.code, 0);
  } finally {
    cleanup(dir);
  }
});

test('inline --option=value syntax works', () => {
  const dir = makeRepo(demoFiles());
  try {
    const res = run(['.', '--format=json', '--budget=500', '--focus=payment'], dir);
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.budget, 500);
    assert.equal(parsed.focus, 'payment');
    assert.ok(parsed.tokens <= 500);
  } finally {
    cleanup(dir);
  }
});
