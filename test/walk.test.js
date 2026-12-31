'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { scan } = require('../src/walk');
const { makeRepo, cleanup, demoFiles } = require('./helpers');

test('scan skips dependencies, ignored files, .env and binaries', () => {
  const dir = makeRepo(demoFiles());
  try {
    const result = scan(dir, {});
    const paths = result.files.map((f) => f.path);
    assert.deepEqual(paths, [
      '.env.example',
      '.gitignore',
      'README.md',
      'package.json',
      'src/greet.js',
      'src/payment.js',
      'src/payment.test.js',
    ]);
    assert.equal(result.name, path.basename(dir));
    assert.equal(result.skipped.envFile, 1);
    assert.equal(result.skipped.binary, 1);
    assert.ok(result.skipped.lockfile >= 0);
    assert.ok(result.skipped.ignored >= 2, 'node_modules dir + secret.txt');
  } finally {
    cleanup(dir);
  }
});

test('scan output is deterministic and sorted', () => {
  const dir = makeRepo(demoFiles());
  try {
    const a = scan(dir, {});
    const b = scan(dir, {});
    assert.deepEqual(a.files.map((f) => f.path), b.files.map((f) => f.path));
    const sorted = [...a.files.map((f) => f.path)].sort();
    assert.deepEqual(a.files.map((f) => f.path), sorted);
  } finally {
    cleanup(dir);
  }
});

test('gitignore:false includes ignored files but not default directories', () => {
  const dir = makeRepo(demoFiles());
  try {
    const result = scan(dir, { gitignore: false });
    const paths = result.files.map((f) => f.path);
    assert.ok(paths.includes('secret.txt'));
    assert.ok(!paths.some((p) => p.startsWith('node_modules/')));
    assert.ok(!paths.includes('.env'));
  } finally {
    cleanup(dir);
  }
});

test('include globs restrict the candidate set', () => {
  const dir = makeRepo(demoFiles());
  try {
    const result = scan(dir, { include: ['src/*.js'] });
    assert.deepEqual(result.files.map((f) => f.path), ['src/greet.js', 'src/payment.js', 'src/payment.test.js']);
    assert.ok(result.skipped.excluded >= 4);
  } finally {
    cleanup(dir);
  }
});

test('explicit include overrides .env and lockfile skipping', () => {
  const dir = makeRepo(demoFiles({ 'package-lock.json': '{"lockfileVersion":3}\n' }));
  try {
    const result = scan(dir, { include: ['.env', 'package-lock.json'] });
    const paths = result.files.map((f) => f.path);
    assert.deepEqual(paths, ['.env', 'package-lock.json']);
  } finally {
    cleanup(dir);
  }
});

test('exclude patterns remove matching files', () => {
  const dir = makeRepo(demoFiles());
  try {
    const result = scan(dir, { exclude: ['src/*.test.js', '*.md'] });
    const paths = result.files.map((f) => f.path);
    assert.ok(!paths.includes('src/payment.test.js'));
    assert.ok(!paths.includes('README.md'));
    assert.ok(paths.includes('src/payment.js'));
  } finally {
    cleanup(dir);
  }
});

test('maxFileBytes skips oversized files', () => {
  const dir = makeRepo({
    'small.txt': 'hello\n',
    'big.txt': 'x'.repeat(5000),
  });
  try {
    const result = scan(dir, { maxFileBytes: 1000 });
    assert.deepEqual(result.files.map((f) => f.path), ['small.txt']);
    assert.equal(result.skipped.tooLarge, 1);
  } finally {
    cleanup(dir);
  }
});

test('binary content is detected even with a text extension', () => {
  const dir = makeRepo({ 'fake.txt': Buffer.from([0x61, 0x00, 0x62, 0x63]) });
  try {
    const result = scan(dir, {});
    assert.equal(result.files.length, 0);
    assert.equal(result.skipped.binary, 1);
  } finally {
    cleanup(dir);
  }
});

test('symlinks and empty files are skipped', () => {
  const dir = makeRepo({ 'real.txt': 'hi\n', 'empty.txt': '' });
  try {
    fs.symlinkSync(path.join(dir, 'real.txt'), path.join(dir, 'link.txt'));
    const result = scan(dir, {});
    assert.deepEqual(result.files.map((f) => f.path), ['real.txt']);
    assert.ok(result.skipped.ignored >= 1);
  } finally {
    cleanup(dir);
  }
});

test('default lockfiles and minified bundles are skipped', () => {
  const dir = makeRepo({
    'app.js': 'console.log(1);\n',
    'app.min.js': 'console.log(1);\n',
    'app.js.map': '{}\n',
    'yarn.lock': '# yarn\n',
  });
  try {
    const result = scan(dir, {});
    assert.deepEqual(result.files.map((f) => f.path), ['app.js']);
    assert.equal(result.skipped.lockfile, 1);
    assert.equal(result.skipped.minified, 2);
  } finally {
    cleanup(dir);
  }
});

test('nested .gitignore-style directory rule ignores whole subtree', () => {
  const dir = makeRepo({
    '.gitignore': 'generated/\n',
    'generated/a.js': 'x\n',
    'generated/deep/b.js': 'y\n',
    'src/a.js': 'z\n',
  });
  try {
    const result = scan(dir, {});
    assert.deepEqual(result.files.map((f) => f.path), ['.gitignore', 'src/a.js']);
  } finally {
    cleanup(dir);
  }
});
