'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { rankFiles, roleOf, tokenize, queryTerms, ROLE_PRIOR } = require('../src/rank');

function entries() {
  return [
    { path: 'README.md', content: '# Demo\n\nA tiny demo repo about payment retry logic and greetings.\n' },
    { path: 'package.json', content: '{"name":"demo","version":"1.0.0"}\n' },
    { path: 'src/payment.js', content: '// retry payment with exponential backoff\nfunction retryPayment(order) { return backoff(order); }\n' },
    { path: 'src/greet.js', content: 'export function greet(name) { return "hello " + name; }\n' },
    { path: 'src/payment.test.js', content: 'test("payment retry", () => {});\n' },
  ];
}

test('roleOf classifies common repository files', () => {
  assert.equal(roleOf('README.md'), 'readme');
  assert.equal(roleOf('docs/README.md'), 'readme');
  assert.equal(roleOf('package.json'), 'manifest');
  assert.equal(roleOf('pyproject.toml'), 'manifest');
  assert.equal(roleOf('src/index.js'), 'entry');
  assert.equal(roleOf('bin/tool.js'), 'entry');
  assert.equal(roleOf('src/payment.js'), 'source');
  assert.equal(roleOf('web/style.css'), 'source');
  assert.equal(roleOf('src/payment.test.js'), 'test');
  assert.equal(roleOf('tests/app.py'), 'test');
  assert.equal(roleOf('pkg/server_test.go'), 'test');
  assert.equal(roleOf('docs/guide.md'), 'docs');
  assert.equal(roleOf('.github/workflows/ci.yml'), 'config');
  assert.equal(roleOf('tsconfig.json'), 'config');
  assert.equal(roleOf('LICENSE'), 'other');
});

test('tokenize lowercases, keeps identifiers, drops single characters', () => {
  assert.deepEqual(tokenize('Hello, world! foo_bar 123 x'), ['hello', 'world', 'foo_bar', '123']);
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize('a b c'), []);
});

test('queryTerms drops stopwords and duplicates', () => {
  assert.deepEqual(queryTerms('how does the payment retry flow work'), ['payment', 'retry', 'flow']);
  assert.deepEqual(queryTerms(['payment', 'retry']), ['payment', 'retry']);
  assert.deepEqual(queryTerms(''), []);
});

test('without focus, files are ranked by role prior', () => {
  const ranked = rankFiles(entries(), '');
  assert.equal(ranked[0].path, 'README.md');
  assert.equal(ranked[1].path, 'package.json');
  assert.equal(ranked[ranked.length - 1].path, 'src/payment.test.js');
  for (const file of ranked) {
    assert.equal(file.score, ROLE_PRIOR[file.role]);
  }
});

test('focus puts the most relevant file first', () => {
  const ranked = rankFiles(entries(), 'payment retry');
  assert.equal(ranked[0].path, 'src/payment.js');
  assert.equal(ranked[1].path, 'src/payment.test.js');
  assert.ok(ranked[0].relevance > 0);
  const greet = ranked.find((f) => f.path === 'src/greet.js');
  assert.equal(greet.relevance, 0);
});

test('focus matches file paths as well as content', () => {
  const files = [
    { path: 'src/auth.js', content: 'export const a = 1;\n' },
    { path: 'src/other.js', content: 'export const b = 2;\n' },
  ];
  const ranked = rankFiles(files, 'auth');
  assert.equal(ranked[0].path, 'src/auth.js');
  assert.ok(ranked[0].relevance > 0);
  assert.equal(ranked[1].relevance, 0);
});

test('ranking is deterministic and does not depend on input order', () => {
  const a = rankFiles(entries(), 'payment retry');
  const b = rankFiles([...entries()].reverse(), 'payment retry');
  assert.deepEqual(a.map((f) => f.path), b.map((f) => f.path));
  assert.deepEqual(a.map((f) => f.score), b.map((f) => f.score));
});

test('scores are sorted descending with focus', () => {
  const ranked = rankFiles(entries(), 'greet hello');
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].score >= ranked[i].score);
  }
  assert.equal(ranked[0].path, 'src/greet.js');
});

test('irrelevant focus still returns a stable role-prior order', () => {
  const ranked = rankFiles(entries(), 'zzzznonexistent');
  assert.equal(ranked[0].path, 'README.md');
  assert.ok(ranked.every((f) => f.relevance === 0));
});
