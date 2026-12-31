'use strict';

/**
 * File ranking.
 *
 * Without a focus query: every file gets a role prior (README and manifests
 * first, tests last) so a full pack opens with the files that orient a reader.
 *
 * With a focus query: files earn relevance from how often the query terms
 * appear in their content and path (saturated BM25-style term frequency with
 * an inverse-document-frequency weight), plus a small role prior as a
 * tie-breaker. Deterministic: equal scores fall back to the path.
 */

const path = require('node:path');

const MANIFESTS = new Set([
  'package.json', 'pyproject.toml', 'requirements.txt', 'setup.py', 'setup.cfg',
  'cargo.toml', 'go.mod', 'composer.json', 'gemfile', 'pubspec.yaml', 'pom.xml',
  'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts',
  'makefile', 'cmakelists.txt', 'mix.exs', 'deno.json', 'deno.jsonc', 'justfile',
  'dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'flake.nix', 'build.zig',
]);

const ROLE_PRIOR = {
  readme: 1.5,
  manifest: 1.35,
  entry: 1.2,
  source: 1.0,
  config: 0.8,
  docs: 0.75,
  other: 0.7,
  test: 0.6,
};

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was', 'were',
  'how', 'what', 'why', 'when', 'where', 'which', 'who', 'you', 'your', 'can', 'could',
  'does', 'did', 'not', 'but', 'all', 'any', 'use', 'using', 'used', 'about', 'please',
  'help', 'find', 'show', 'tell', 'give', 'want', 'need', 'does', 'has', 'have', 'its',
  'file', 'files', 'code', 'line', 'lines', 'function', 'functions', 'where', 'there',
  'their', 'them', 'then', 'than', 'also', 'just', 'like', 'make', 'made',
  'work', 'works', 'working', 'explain', 'explains', 'describe', 'overview',
]);

const SOURCE_EXT = /\.(js|mjs|cjs|ts|mts|cts|tsx|jsx|py|rb|go|rs|java|kt|kts|c|h|cc|cpp|hpp|cs|php|swift|m|mm|dart|lua|sh|bash|zsh|fish|ps1|sql|html|htm|css|scss|sass|less|vue|svelte|astro|r|pl|pm|ex|exs|erl|hs|clj|scala|zig|nim|v|sol|graphql|gql|proto|tf|nix)$/i;

const CONFIG_EXT = /\.(json|jsonc|json5|ya?ml|toml|ini|cfg|conf|xml|properties|lock|env)$/i;

function basename(rel) {
  return rel.split('/').pop().toLowerCase();
}

function roleOf(rel) {
  const base = basename(rel);
  const lower = rel.toLowerCase();
  if (/^readme(\.|$)/.test(base)) return 'readme';
  if (MANIFESTS.has(base)) return 'manifest';
  if (/(^|\/)(tests?|__tests__|spec|specs|testing)\//.test(lower)
    || /\.(test|spec)\.[a-z0-9]+$/.test(lower)
    || /_test\.(go|py|rb|rs|exs|c|cc|cpp)$/.test(lower)) return 'test';
  if (/(^|\/)docs?\//.test(lower) || /\.(md|mdx|rst|txt)$/.test(lower)) return 'docs';
  if (/(^|\/)(bin|cmd)\//.test(lower)
    || /^(index|main|app|cli|server|mod|lib|__init__|__main__)(\.[a-z0-9]+)?$/.test(base)) return 'entry';
  if (CONFIG_EXT.test(base) || base.startsWith('.')) return 'config';
  if (SOURCE_EXT.test(base)) return 'source';
  return 'other';
}

function tokenize(text) {
  const out = [];
  if (!text) return out;
  const lower = String(text).toLowerCase();
  let start = -1;
  for (let i = 0; i <= lower.length; i++) {
    const c = i < lower.length ? lower.charCodeAt(i) : -1;
    const isWord = (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95;
    if (isWord) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= 2) out.push(lower.slice(start, i));
      start = -1;
    }
  }
  return out;
}

function queryTerms(focus) {
  const raw = Array.isArray(focus) ? focus.join(' ') : focus || '';
  return [...new Set(tokenize(raw).filter((t) => !STOPWORDS.has(t)))];
}

/** Deterministic path tie-break: shorter paths first, then alphabetical. */
function comparePath(a, b) {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

/**
 * Rank files in place-safe way (returns a new sorted array).
 * Each input entry needs `path` and `content` (optional).
 * Each output entry gains `role`, `score`, `relevance`, `tokens`.
 */
function rankFiles(files, focus) {
  const terms = queryTerms(focus);
  const docs = files.map((file) => {
    const tokens = tokenize(file.content || '');
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    return { file, tf, pathLower: file.path.toLowerCase(), role: roleOf(file.path) };
  });

  const df = new Map();
  if (terms.length) {
    for (const term of terms) {
      let count = 0;
      for (const doc of docs) {
        if (doc.tf.has(term) || doc.pathLower.includes(term)) count += 1;
      }
      df.set(term, count);
    }
  }
  const n = docs.length || 1;

  for (const doc of docs) {
    const prior = ROLE_PRIOR[doc.role] || 0.7;
    let relevance = 0;
    for (const term of terms) {
      const docFreq = df.get(term) || 0;
      if (docFreq === 0) continue;
      const idf = Math.log(1 + n / docFreq);
      const tf = doc.tf.get(term) || 0;
      const contentPart = tf > 0 ? tf / (tf + 1.5) : 0;
      const pathPart = doc.pathLower.includes(term) ? 0.75 : 0;
      relevance += idf * (contentPart + pathPart);
    }
    doc.file.role = doc.role;
    doc.file.relevance = Math.round(relevance * 1000) / 1000;
    doc.file.score = terms.length
      ? Math.round((relevance * 100 + prior) * 1000) / 1000
      : prior;
  }

  docs.sort((a, b) => {
    if (b.file.score !== a.file.score) return b.file.score - a.file.score;
    return comparePath(a.file, b.file);
  });
  return docs.map((d) => d.file);
}

module.exports = { rankFiles, roleOf, tokenize, queryTerms, ROLE_PRIOR, STOPWORDS };
