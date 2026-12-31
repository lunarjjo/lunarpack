'use strict';

/**
 * Output renderers: markdown (default), xml, plain text and json.
 * Deterministic: the same files, focus and budget always produce identical
 * bytes. No timestamps, no absolute paths, no machine-specific data.
 */

const path = require('node:path');
const { estimateTokens, formatTokens } = require('./tokens');

const EXT_LANG = {
  js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', ts: 'ts', mts: 'ts', cts: 'ts', tsx: 'tsx',
  json: 'json', jsonc: 'jsonc', json5: 'json5', md: 'markdown', mdx: 'markdown', rst: 'rst',
  py: 'python', pyi: 'python', rb: 'ruby', go: 'go', rs: 'rust', java: 'java',
  kt: 'kotlin', kts: 'kotlin', c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp',
  cs: 'csharp', php: 'php', swift: 'swift', m: 'objectivec', mm: 'objectivec', dart: 'dart',
  lua: 'lua', sh: 'bash', bash: 'bash', zsh: 'zsh', fish: 'fish', ps1: 'powershell',
  sql: 'sql', html: 'html', htm: 'html', css: 'css', scss: 'scss', sass: 'sass', less: 'less',
  vue: 'vue', svelte: 'svelte', astro: 'astro', yml: 'yaml', yaml: 'yaml', toml: 'toml',
  ini: 'ini', cfg: 'ini', conf: 'ini', xml: 'xml', svg: 'xml', txt: 'text',
  graphql: 'graphql', gql: 'graphql', proto: 'protobuf', tf: 'hcl', hcl: 'hcl', nix: 'nix',
  r: 'r', pl: 'perl', pm: 'perl', ex: 'elixir', exs: 'elixir', erl: 'erlang', hs: 'haskell',
  clj: 'clojure', cljs: 'clojure', scala: 'scala', zig: 'zig', nim: 'nim', v: 'v', sol: 'solidity',
  gradle: 'groovy', groovy: 'groovy', bat: 'batch', cmd: 'batch', mk: 'makefile', cmake: 'cmake',
  lock: 'text', env: 'dotenv', properties: 'properties', csv: 'csv', tsv: 'tsv', diff: 'diff',
  patch: 'diff', wasm: 'wasm', tfvars: 'hcl', http: 'http', prisma: 'prisma',
};

const SPECIAL_LANG = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  cmakelists: 'cmake',
  gemfile: 'ruby',
  rakefile: 'ruby',
  podfile: 'ruby',
  justfile: 'just',
  procfile: 'text',
  vagrantfile: 'ruby',
  jenkinsfile: 'groovy',
  '.gitignore': 'gitignore',
  '.dockerignore': 'gitignore',
  '.npmignore': 'gitignore',
  '.editorconfig': 'ini',
  '.env': 'dotenv',
};

function languageOf(filePath) {
  const base = filePath.split('/').pop().toLowerCase();
  if (SPECIAL_LANG[base]) return SPECIAL_LANG[base];
  if (base.startsWith('dockerfile')) return 'dockerfile';
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return 'text';
  return EXT_LANG[base.slice(idx + 1)] || 'text';
}

/** Longest run of backticks in `text`, so fences never collide with content. */
function fenceFor(text) {
  let longest = 0;
  let run = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 96) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
  }
  return '`'.repeat(Math.max(3, longest + 1));
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Render a compact tree from relative file paths. Directories come before
 * files, each group sorted, two-space indentation.
 */
function renderTree(paths) {
  const root = { dirs: new Map(), files: [] };
  for (const rel of [...paths].sort()) {
    const parts = String(rel).split('/').filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node.dirs.has(parts[i])) node.dirs.set(parts[i], { dirs: new Map(), files: [] });
      node = node.dirs.get(parts[i]);
    }
    node.files.push(parts[parts.length - 1]);
  }
  const lines = [];
  (function emit(node, depth) {
    const pad = '  '.repeat(depth);
    for (const dir of [...node.dirs.keys()].sort()) {
      lines.push(pad + dir + '/');
      emit(node.dirs.get(dir), depth + 1);
    }
    for (const file of [...node.files].sort()) lines.push(pad + file);
  })(root, 0);
  return lines.join('\n');
}

function summaryBits(result) {
  const bits = [];
  bits.push(`${result.stats.packedFiles} ${result.stats.packedFiles === 1 ? 'file' : 'files'}`);
  bits.push(`~${formatTokens(result.stats.totalTokens)} tokens`);
  if (result.budget > 0) bits.push(`budget ${formatTokens(result.budget)}`);
  if (result.focus) bits.push(`focus "${result.focus.replace(/"/g, "'")}"`);
  if (result.stats.redacted > 0) bits.push(`${result.stats.redacted} redacted`);
  if (result.stats.omitted > 0) bits.push(`${result.stats.omitted} omitted`);
  return bits.join(' · ');
}

function renderHeader(result, totalTokens) {
  const stats = { ...result.stats, totalTokens };
  const withStats = { ...result, stats };
  if (result.format === 'xml') {
    const attrs = [
      `root="${xmlEscape(result.rootName)}"`,
      `files="${stats.packedFiles}"`,
      `tokens="${totalTokens}"`,
    ];
    if (result.budget > 0) attrs.push(`budget="${result.budget}"`);
    if (result.focus) attrs.push(`focus="${xmlEscape(result.focus)}"`);
    if (stats.redacted > 0) attrs.push(`redacted="${stats.redacted}"`);
    return `<lunarpack ${attrs.join(' ')}>`;
  }
  if (result.format === 'plain') {
    return [
      `LUNARPACK CONTEXT — ${result.rootName}`,
      summaryBits(withStats),
    ].join('\n');
  }
  // markdown
  const lines = [`# lunarpack context — ${result.rootName}`, ''];
  lines.push(`> ${summaryBits(withStats)}`);
  if (result.stats.truncated > 0) {
    lines.push(`> ${stats.truncated} file(s) truncated to stay inside the budget.`);
  }
  if (stats.omittedNote) lines.push(`> ${stats.omittedNote}`);
  return lines.join('\n');
}

function fileBody(file) {
  let content = file.content;
  if (content.length > 0 && !content.endsWith('\n')) content += '\n';
  return content;
}

function renderMarkdownBody(result) {
  const parts = [];
  parts.push('## File tree');
  parts.push('');
  parts.push('```text');
  parts.push(result.tree || '(empty)');
  parts.push('```');
  for (const file of result.files) {
    const fence = fenceFor(file.content);
    parts.push('');
    parts.push('---');
    parts.push('');
    parts.push(`## \`${file.path}\``);
    parts.push('');
    parts.push(fence + file.language);
    const body = fileBody(file);
    parts.push(body.endsWith('\n') ? body.slice(0, -1) : body);
    parts.push(fence);
  }
  return parts.join('\n');
}

function renderXmlBody(result) {
  const parts = [];
  parts.push('<tree>');
  parts.push(xmlEscape(result.tree || ''));
  parts.push('</tree>');
  for (const file of result.files) {
    const attrs = [
      `path="${xmlEscape(file.path)}"`,
      `language="${xmlEscape(file.language)}"`,
      `tokens="${file.tokens}"`,
    ];
    if (file.truncated) attrs.push('truncated="true"');
    parts.push(`<file ${attrs.join(' ')}>`);
    parts.push(xmlEscape(fileBody(file)));
    parts.push('</file>');
  }
  return parts.join('\n');
}

function renderPlainBody(result) {
  const parts = [];
  parts.push('FILE TREE');
  parts.push(result.tree || '(empty)');
  parts.push('END FILE TREE');
  for (const file of result.files) {
    const flags = [`~${formatTokens(file.tokens)} tokens`];
    if (file.truncated) flags.push('truncated');
    parts.push('');
    parts.push(`===== FILE: ${file.path} (${file.language}, ${flags.join(', ')}) =====`);
    const body = fileBody(file);
    parts.push(body.endsWith('\n') ? body.slice(0, -1) : body);
    parts.push('===== END FILE =====');
  }
  return parts.join('\n');
}

function renderJson(result) {
  // JSON output is a manifest with contents; budget counts file content tokens
  // plus the tree (envelope formatting is not counted, matching other formats).
  return JSON.stringify({
    root: result.rootName,
    focus: result.focus || null,
    budget: result.budget > 0 ? result.budget : null,
    tokens: result.stats.totalTokens,
    redacted: result.stats.redacted,
    tree: result.tree,
    files: result.files.map((file) => ({
      path: file.path,
      language: file.language,
      tokens: file.tokens,
      bytes: file.bytes,
      truncated: !!file.truncated,
      redacted: file.redacted || undefined,
      content: file.content,
    })),
  }, null, 2);
}

/**
 * Render the full document for a result.
 * totalTokens is a self-consistent estimate computed from the final text
 * (for JSON: the sum of packed file tokens + tree estimate).
 * @returns {{text: string, totalTokens: number}}
 */
function renderDocument(result) {
  if (result.format === 'json') {
    let total = 40 + estimateTokens(result.tree || '');
    for (const file of result.files) total += file.tokens + 8;
    result.stats.totalTokens = total;
    return { text: renderJson(result), totalTokens: total };
  }
  const body = result.format === 'xml' ? renderXmlBody(result) : result.format === 'plain' ? renderPlainBody(result) : renderMarkdownBody(result);
  const trailer = result.format === 'xml' ? '\n</lunarpack>\n' : '\n';
  const sep = result.format === 'markdown' ? '\n\n' : '\n';
  let total = estimateTokens(renderHeader(result, 999999) + sep + body + trailer);
  for (let i = 0; i < 2; i++) {
    result.stats.totalTokens = total;
    const text = renderHeader(result, total) + sep + body + trailer;
    total = estimateTokens(text);
  }
  result.stats.totalTokens = total;
  const text = renderHeader(result, total) + sep + body + trailer;
  return { text, totalTokens: estimateTokens(text) };
}

/** Turn "src/auth.js" into a compact display name for error messages. */
function displayPath(root, rel) {
  return root ? path.join(root, rel) : rel;
}

module.exports = {
  renderDocument,
  renderTree,
  languageOf,
  fenceFor,
  xmlEscape,
  summaryBits,
  displayPath,
};
