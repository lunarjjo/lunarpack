'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { renderDocument, renderTree, languageOf, fenceFor, xmlEscape, summaryBits } = require('../src/render');

function baseResult(overrides = {}) {
  const file = {
    path: 'src/a.js',
    language: 'js',
    tokens: 5,
    bytes: 20,
    truncated: false,
    redacted: null,
    content: 'const a = 1;\n',
  };
  return {
    root: '/tmp/demo',
    rootName: 'demo',
    format: 'markdown',
    focus: '',
    budget: 0,
    redact: true,
    tree: renderTree(['src/a.js']),
    files: [file],
    stats: { packedFiles: 1, scannedFiles: 1, totalTokens: 0, redacted: 0, omitted: 0, truncated: 0, budget: 0 },
    ...overrides,
  };
}

test('renderTree lists directories before files with two-space indentation', () => {
  const tree = renderTree(['src/a.js', 'README.md', 'src/deep/b.js', 'test/a.js']);
  assert.equal(tree, [
    'src/',
    '  deep/',
    '    b.js',
    '  a.js',
    'test/',
    '  a.js',
    'README.md',
  ].join('\n'));
});

test('renderTree is empty for no paths', () => {
  assert.equal(renderTree([]), '');
});

test('languageOf maps extensions and special filenames', () => {
  assert.equal(languageOf('src/app.tsx'), 'tsx');
  assert.equal(languageOf('src/app.mjs'), 'js');
  assert.equal(languageOf('docs/guide.md'), 'markdown');
  assert.equal(languageOf('style.css'), 'css');
  assert.equal(languageOf('Dockerfile'), 'dockerfile');
  assert.equal(languageOf('dockerfile.dev'), 'dockerfile');
  assert.equal(languageOf('Makefile'), 'makefile');
  assert.equal(languageOf('web/app.js'), 'js');
  assert.equal(languageOf('data.unknownext'), 'text');
  assert.equal(languageOf('.gitignore'), 'gitignore');
});

test('fenceFor avoids colliding with backticks inside content', () => {
  assert.equal(fenceFor('plain code'), '```');
  assert.equal(fenceFor('use ```js\nx\n``` here'), '````');
  assert.equal(fenceFor('no ticks'), '```');
});

test('xmlEscape escapes markup characters', () => {
  assert.equal(xmlEscape('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});

test('markdown document has header, blank line, tree and fenced files', () => {
  const result = baseResult();
  const { text, totalTokens } = renderDocument(result);
  assert.ok(text.startsWith('# lunarpack context — demo\n\n> 1 file · '));
  assert.ok(totalTokens > 5);
  assert.equal(result.stats.totalTokens, totalTokens);
  assert.ok(text.includes('## File tree'));
  assert.ok(text.includes('```text\nsrc/\n  a.js\n```'));
  assert.ok(text.includes('## `src/a.js`'));
  assert.ok(text.includes('```js\nconst a = 1;\n```'));
});

test('markdown summary includes focus, budget, redaction and omitted counts', () => {
  const result = baseResult({
    focus: 'auth flow',
    budget: 32000,
    files: [{ path: 'src/a.js', language: 'js', tokens: 5, bytes: 20, truncated: false, redacted: { 'github-token': 2 }, content: 'x\n' }],
    stats: { packedFiles: 3, scannedFiles: 9, totalTokens: 0, redacted: 2, omitted: 4, truncated: 1, budget: 32000 },
  });
  const { text } = renderDocument(result);
  assert.ok(text.includes('3 files'));
  assert.ok(text.includes('budget 32k'));
  assert.ok(text.includes('focus "auth flow"'));
  assert.ok(text.includes('2 redacted'));
  assert.ok(text.includes('4 omitted'));
  assert.ok(text.includes('truncated to stay inside the budget'));
});

test('markdown uses a longer fence when content contains triple backticks', () => {
  const content = 'example:\n```js\nlet x = 1;\n```\n';
  const result = baseResult({
    files: [{ path: 'README.md', language: 'markdown', tokens: 12, bytes: content.length, truncated: false, redacted: null, content }],
  });
  const { text } = renderDocument(result);
  assert.ok(text.includes('````markdown'));
  assert.ok(text.includes('````\n') || text.endsWith('````\n'));
});

test('xml document is well-formed around escaped content', () => {
  const result = baseResult({
    format: 'xml',
    focus: 'a & b',
    budget: 32000,
    files: [{
      path: 'src/a.js', language: 'js', tokens: 5, bytes: 20, truncated: false, redacted: null,
      content: 'if (a < b && c > d) { return "<tag>"; }\n',
    }],
  });
  const { text } = renderDocument(result);
  assert.ok(text.startsWith('<lunarpack root="demo" files="1" tokens="'));
  assert.ok(text.includes('focus="a &amp; b"'));
  assert.ok(text.includes('<file path="src/a.js" language="js" tokens="5">'));
  assert.ok(text.includes('if (a &lt; b &amp;&amp; c &gt; d) { return &quot;&lt;tag&gt;&quot;; }'));
  assert.ok(!text.includes('return "<tag>"'));
  assert.ok(text.endsWith('</lunarpack>\n'));
});

test('plain document uses FILE banners', () => {
  const result = baseResult({ format: 'plain' });
  const { text } = renderDocument(result);
  assert.ok(text.startsWith('LUNARPACK CONTEXT — demo\n1 file · '));
  assert.ok(text.includes('FILE TREE\nsrc/\n  a.js\nEND FILE TREE'));
  assert.ok(text.includes('===== FILE: src/a.js (js, ~5 tokens) ====='));
  assert.ok(text.includes('===== END FILE ====='));
});

test('json document carries contents and parses back', () => {
  const result = baseResult({
    format: 'json',
    files: [{ path: 'src/a.js', language: 'js', tokens: 5, bytes: 20, truncated: false, redacted: { 'aws-key': 1 }, content: 'const a = 1;\n' }],
  });
  const { text, totalTokens } = renderDocument(result);
  const parsed = JSON.parse(text);
  assert.equal(parsed.root, 'demo');
  assert.equal(parsed.files.length, 1);
  assert.equal(parsed.files[0].path, 'src/a.js');
  assert.equal(parsed.files[0].content, 'const a = 1;\n');
  assert.deepEqual(parsed.files[0].redacted, { 'aws-key': 1 });
  assert.equal(parsed.tokens, totalTokens);
  assert.ok(totalTokens >= 5);
});

test('summaryBits is pipe-friendly', () => {
  const bits = summaryBits({ stats: { packedFiles: 2, totalTokens: 12500, redacted: 0, omitted: 0 }, budget: 0, focus: '' });
  assert.equal(bits, '2 files · ~12.5k tokens');
});

test('rendering is deterministic', () => {
  const a = renderDocument(baseResult());
  const b = renderDocument(baseResult());
  assert.equal(a.text, b.text);
  assert.equal(a.totalTokens, b.totalTokens);
});
