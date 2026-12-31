'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  compileRule,
  createIgnore,
  matchesGlob,
  globToSource,
  extOf,
  isDefaultBinaryExt,
  isDefaultLockFile,
  isMinified,
  isEnvFile,
  DEFAULT_IGNORED_DIRS,
} = require('../src/ignore');
const { makeRepo, cleanup } = require('./helpers');

test('compileRule skips comments and blank lines', () => {
  assert.equal(compileRule(''), null);
  assert.equal(compileRule('   '), null);
  assert.equal(compileRule('# comment'), null);
  assert.notEqual(compileRule('*.log'), null);
});

test('simple name rules match at any depth and below directories', () => {
  const rule = compileRule('node_modules');
  assert.ok(rule.regex.test('node_modules'));
  assert.ok(rule.regex.test('node_modules/pkg/index.js'));
  assert.ok(rule.regex.test('packages/app/node_modules/x.js'));
  assert.ok(!rule.regex.test('my_node_modules_file.js'));

  const log = compileRule('*.log');
  assert.ok(log.regex.test('debug.log'));
  assert.ok(log.regex.test('logs/app.log'));
  assert.ok(!log.regex.test('logs/app.txt'));
});

test('directory-only rules match directories, not files of the same name', () => {
  const rule = compileRule('dist/');
  assert.equal(rule.dirOnly, true);
  const ignores = createIgnore('/nonexistent-root', { extra: ['dist/'], readGitignore: false });
  assert.equal(ignores('dist', true), true);
  assert.equal(ignores('packages/web/dist', true), true);
  assert.equal(ignores('dist/bundle.js', false), true);
  assert.equal(ignores('src/dist', false), false, 'a file named dist is not a directory');
  assert.equal(ignores('src/app.js', false), false);
});

test('anchored rules only match from the root', () => {
  const rootOnly = compileRule('/build');
  assert.ok(rootOnly.regex.test('build'));
  assert.ok(rootOnly.regex.test('build/out.js'));
  assert.ok(!rootOnly.regex.test('src/build/out.js'));

  const nested = compileRule('docs/api');
  assert.ok(nested.regex.test('docs/api'));
  assert.ok(nested.regex.test('docs/api/index.md'));
  assert.ok(!nested.regex.test('other/docs/api/index.md'));
});

test('globstar, question mark and character classes work', () => {
  const fixtures = compileRule('**/fixtures/**');
  assert.ok(fixtures.regex.test('fixtures/a.txt'));
  assert.ok(fixtures.regex.test('test/fixtures/deep/b.txt'));
  assert.ok(!fixtures.regex.test('test/other/a.txt'));

  const wildcard = compileRule('a?c.txt');
  assert.ok(wildcard.regex.test('abc.txt'));
  assert.ok(!wildcard.regex.test('abbc.txt'));

  const cls = compileRule('file[0-9].txt');
  assert.ok(cls.regex.test('file3.txt'));
  assert.ok(!cls.regex.test('filex.txt'));

  const globstarAll = compileRule('src/**/*.ts');
  assert.ok(globstarAll.regex.test('src/a.ts'));
  assert.ok(globstarAll.regex.test('src/deep/nested/b.ts'));
  assert.ok(!globstarAll.regex.test('src/a.js'));
});

test('negation re-includes a previously ignored path', () => {
  const ignores = createIgnore('/nonexistent-root', {
    extra: ['*.log', '!important.log', 'logs/', '!logs/keep.txt'],
    readGitignore: false,
  });
  assert.equal(ignores('debug.log', false), true);
  assert.equal(ignores('important.log', false), false);
  assert.equal(ignores('logs/app.log', false), true);
  // The parent directory stays ignored; that mirrors git (cannot re-include
  // files inside an ignored directory).
  assert.equal(ignores('logs', true), true);
});

test('createIgnore reads the root .gitignore when present', () => {
  const dir = makeRepo({ '.gitignore': 'node_modules/\n*.tmp\n' });
  try {
    const ignores = createIgnore(dir, {});
    assert.equal(ignores('node_modules/x.js', false), true);
    assert.equal(ignores('scratch.tmp', false), true);
    assert.equal(ignores('src/main.js', false), false);
  } finally {
    cleanup(dir);
  }
});

test('createIgnore works without a .gitignore file', () => {
  const dir = makeRepo({ 'a.txt': 'x' });
  try {
    const ignores = createIgnore(dir, {});
    assert.equal(ignores('a.txt', false), false);
  } finally {
    cleanup(dir);
  }
});

test('matchesGlob handles include-style patterns', () => {
  assert.equal(matchesGlob('*.ts', 'src/a.ts'), true);
  assert.equal(matchesGlob('*.ts', 'src/a.js'), false);
  assert.equal(matchesGlob('src/**', 'src/deep/a.js'), true);
  assert.equal(matchesGlob('docs/*.md', 'docs/a.md'), true);
  assert.equal(matchesGlob('docs/*.md', 'docs/deep/a.md'), false);
  assert.equal(matchesGlob('src/*.js', 'src/a.js'), true);
});

test('globToSource escapes regex metacharacters', () => {
  assert.equal(globToSource('a.b+c'), 'a\\.b\\+c');
  assert.equal(globToSource('file?.txt'), 'file[^/]\\.txt');
  assert.equal(globToSource('**/*.js'), '(?:.*/)?[^/]*\\.js');
});

test('helper classifiers', () => {
  assert.equal(extOf('src/App.TSX'), 'tsx');
  assert.equal(extOf('.gitignore'), '');
  assert.equal(isDefaultBinaryExt('assets/logo.PNG'), true);
  assert.equal(isDefaultBinaryExt('src/index.js'), false);
  assert.equal(isDefaultLockFile('package-lock.json'), true);
  assert.equal(isDefaultLockFile('Cargo.lock'), true);
  assert.equal(isDefaultLockFile('package.json'), false);
  assert.equal(isMinified('dist/app.min.js'), true);
  assert.equal(isMinified('dist/app.js.map'), true);
  assert.equal(isMinified('src/app.js'), false);
  assert.equal(isEnvFile('.env'), true);
  assert.equal(isEnvFile('config/.env.local'), true);
  assert.equal(isEnvFile('.env.example'), false);
  assert.equal(isEnvFile('config/.env.sample'), false);
  assert.equal(isEnvFile('src/env.js'), false);
  assert.ok(DEFAULT_IGNORED_DIRS.has('node_modules'));
  assert.ok(DEFAULT_IGNORED_DIRS.has('.git'));
});
