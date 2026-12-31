'use strict';

/**
 * Secret redaction that runs before anything is packed.
 *
 * Two goals:
 *   1. never leak credentials into an AI context / clipboard / log
 *   2. never break code: only the secret value is replaced, the key name,
 *      quotes and structure stay intact so the model still understands the code
 *
 * Every replacement is a fixed marker `[REDACTED:<rule>]`. The report carries
 * rule names and counts only — never the matched value.
 */

const MARKER = (rule) => `[REDACTED:${rule}]`;

const PLACEHOLDER_RE = /^(?:your|you_|my_|xxx+|changeme|change_me|placeholder|example|sample|dummy|fake|insert|replace|todo|none|null|undefined|true|false|test|testing|redacted|secret_here|enter_|<|\$|\{\{|\()/i;
const PATHLIKE_RE = /^[A-Za-z0-9_@~.-]*(?:\/[A-Za-z0-9_.@-]+)+$/;

function looksLikeSecret(value, quoted) {
  if (!value) return false;
  if (PLACEHOLDER_RE.test(value)) return false;
  if (value.startsWith('[') || value.startsWith('*')) return false;
  // Repeated single character, e.g. "xxxxxxxxxxxx" or "000000000000".
  if (/^(.)\1{5,}$/.test(value)) return false;
  if (value === 'REDACTED' || /^REDACTED:/.test(value)) return false;
  if (quoted) {
    return value.length >= 12 && (/\d/.test(value) || value.length >= 16 || /[a-z]/.test(value) && /[A-Z]/.test(value));
  }
  // Unquoted values (env style, yaml): avoid grabbing paths and expressions.
  if (/[.()]/.test(value)) return false;
  if (PATHLIKE_RE.test(value)) return false;
  return value.length >= 12;
}

/** Ordered specific rules first, generic heuristics last. */
const RULES = [
  {
    id: 'private-key',
    re: /-----BEGIN ([A-Z0-9 ]*)PRIVATE KEY-----[\s\S]*?-----END \1PRIVATE KEY-----/g,
    replace: () => MARKER('private-key'),
  },
  {
    id: 'github-token',
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replace: () => MARKER('github-token'),
  },
  {
    id: 'aws-key',
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replace: () => MARKER('aws-key'),
  },
  {
    id: 'slack-token',
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
    replace: () => MARKER('slack-token'),
  },
  {
    id: 'stripe-key',
    re: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    replace: () => MARKER('stripe-key'),
  },
  {
    id: 'google-key',
    re: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    replace: () => MARKER('google-key'),
  },
  {
    id: 'jwt',
    re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replace: () => MARKER('jwt'),
  },
  {
    id: 'url-credentials',
    re: /\b([a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)([^/\s@]+)(@)/g,
    replace: (m, prefix, pass, at) => (looksLikeSecret(pass, true) || pass.length >= 8 && pass !== 'password' && pass !== 'pass'
      ? prefix + MARKER('url-credentials') + at
      : m),
  },
  {
    id: 'bearer-token',
    re: /\b(Bearer\s+)([A-Za-z0-9._~+/-]{20,}=*)/g,
    replace: (m, prefix, value) => (looksLikeSecret(value, true) ? prefix + MARKER('bearer-token') : m),
  },
  {
    id: 'secret-assignment',
    re: /\b((?:[A-Za-z0-9_.-]{0,40})(?:api[_-]?key|apikey|secret(?:_?key)?|token|passwd|password|pwd|access[_-]?key|private[_-]?key|auth[_-]?key|client[_-]?secret|encryption[_-]?key|signing[_-]?key|app[_-]?key|session[_-]?secret|webhook[_-]?secret|jwt[_-]?secret)\b["']?\s*[:=]\s*)(["']?)([A-Za-z0-9_\-+/=]{12,})\2/gi,
    replace: (m, prefix, quote, value) => {
      // Keys like `token` alone are usually counters/state; require a plausible value.
      if (!looksLikeSecret(value, quote.length > 0)) return m;
      return prefix + quote + MARKER('secret-assignment') + quote;
    },
  },
];

/** `.env` files: redact every value, keep every key. `KEY=v` -> `KEY=[REDACTED:env]`. */
function redactEnv(text) {
  return text.replace(/^(\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_.]*\s*=\s*)(.*)$/gm, (m, prefix, value) => {
    if (!value || value.startsWith('#') || value === '""' || value === "''") return m;
    if (/^\[REDACTED:/.test(value)) return m;
    return prefix + MARKER('env');
  });
}

function isEnvFileName(fileName) {
  if (!fileName) return false;
  const base = String(fileName).split(/[\\/]/).pop().toLowerCase();
  if (base === '.env') return true;
  if (base.startsWith('.env.')) return true;
  return base.endsWith('.env');
}

/**
 * Redact secrets in `text`.
 * @param {string} text
 * @param {{fileName?: string}} options
 * @returns {{text: string, hits: Record<string, number>, total: number}}
 */
function redact(text, options = {}) {
  const input = text == null ? '' : String(text);
  const hits = {};
  const addHit = (rule, count) => {
    hits[rule] = (hits[rule] || 0) + count;
  };

  if (isEnvFileName(options.fileName) && !/\.(example|sample|template)$/i.test(String(options.fileName))) {
    let count = 0;
    const next = input.replace(/^([ \t]*(?:export[ \t]+)?[A-Za-z_][A-Za-z0-9_.]*[ \t]*=[ \t]*)(.*)$/gm, (m, prefix, value) => {
      if (!value || value.startsWith('#') || value === '""' || value === "''") return m;
      if (/^\[REDACTED:/.test(value)) return m;
      // Keep a trailing inline comment out of the secret when clear.
      count += 1;
      return prefix + MARKER('env');
    });
    if (count > 0) addHit('env', count);
    return finish(next, hits);
  }

  let out = input;
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let count = 0;
    out = out.replace(rule.re, (...args) => {
      const replaced = rule.replace(...args);
      if (replaced !== args[0]) count += 1;
      return replaced;
    });
    // Only count real replacements for rules that may return the match intact.
    if (rule.id === 'secret-assignment' || rule.id === 'url-credentials' || rule.id === 'bearer-token') {
      count = countMarkers(out, rule.id);
    }
    if (count > 0) addHit(rule.id, count);
  }
  return finish(out, hits);
}

function countMarkers(text, ruleId) {
  const marker = MARKER(ruleId);
  let count = 0;
  let idx = 0;
  while ((idx = text.indexOf(marker, idx)) !== -1) {
    count += 1;
    idx += marker.length;
  }
  return count;
}

function finish(text, hits) {
  let total = 0;
  for (const key of Object.keys(hits)) total += hits[key];
  return { text, hits, total };
}

module.exports = { redact, redactEnv, looksLikeSecret, isEnvFileName, RULES, MARKER };
