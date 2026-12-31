'use strict';

/**
 * The packing pipeline:
 *   scan -> read -> redact -> rank -> fit to budget -> render
 *
 * `pack()` is pure with respect to its inputs and the filesystem under root;
 * the same tree, focus, budget, format and redact flag give identical output.
 */

const fs = require('node:fs');
const path = require('node:path');
const { scan, DEFAULT_MAX_FILE_BYTES } = require('./walk');
const { estimateTokens, formatTokens, parseBudget } = require('./tokens');
const { redact: redactText } = require('./redact');
const { rankFiles } = require('./rank');
const { renderDocument, renderTree, languageOf } = require('./render');

const FORMATS = ['markdown', 'xml', 'plain', 'json'];
const FORMAT_ALIASES = {
  md: 'markdown', markdown: 'markdown', xml: 'xml',
  plain: 'plain', txt: 'plain', text: 'plain', json: 'json',
};

const CONFIG_FILE = '.lunarpack.json';

function normalizeFormat(input, fallback = 'markdown') {
  if (input == null || input === '') return fallback;
  const key = String(input).trim().toLowerCase();
  const format = FORMAT_ALIASES[key];
  if (!format) throw new Error(`Unknown format "${input}". Use one of: ${FORMATS.join(', ')}.`);
  return format;
}

function readConfig(root, configOption) {
  if (configOption === false || configOption === null) return {};
  if (configOption && typeof configOption === 'object') return configOption;
  const file = path.join(root, CONFIG_FILE);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return {};
    throw new Error(`Cannot read ${CONFIG_FILE}: ${err.message}`);
  }
  if (!raw.trim()) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid ${CONFIG_FILE}: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid ${CONFIG_FILE}: expected a JSON object.`);
  }
  return parsed;
}

function asArray(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return [String(value)].filter(Boolean);
}

function asFocus(value) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.join(' ').replace(/\s+/g, ' ').trim();
  return String(value).replace(/\s+/g, ' ').trim();
}

const TRUNCATION_NOTE = (tokens) => `\n... [lunarpack: truncated, ~${formatTokens(tokens)} tokens omitted]`;

/** Cut `text` to roughly `maxChars`, preferring a line boundary. */
function truncateText(text, maxChars) {
  if (maxChars >= text.length) return { text, removed: 0 };
  let cut = Math.max(0, Math.floor(maxChars));
  const nl = text.lastIndexOf('\n', cut);
  if (nl > cut * 0.6) cut = nl;
  const kept = text.slice(0, cut);
  const removed = text.length - kept.length;
  return { text: kept, removed };
}

/**
 * Pack a repository.
 * @param {object} options
 * @returns {{text: string, result: object}}
 */
function pack(options = {}) {
  const root = path.resolve(options.root || '.');
  let rootStat;
  try {
    rootStat = fs.statSync(root);
  } catch {
    throw new Error(`Path not found: ${root}`);
  }
  if (!rootStat.isDirectory()) throw new Error(`Not a directory: ${root}`);

  const config = readConfig(root, options.config);
  const format = normalizeFormat(options.format !== undefined ? options.format : config.format);
  const budgetRaw = options.budget !== undefined ? options.budget : config.budget !== undefined ? config.budget : 0;
  const budget = parseBudget(budgetRaw == null ? 0 : budgetRaw);
  if (budget === null) throw new Error(`Invalid budget "${budgetRaw}". Use a token count like 32k or 64000.`);
  const redact = options.redact !== undefined ? !!options.redact : config.redact !== undefined ? !!config.redact : true;
  const focus = asFocus(options.focus !== undefined ? options.focus : config.focus);
  const include = [...asArray(config.include), ...asArray(options.include)];
  const exclude = [...asArray(config.exclude), ...asArray(options.exclude)];
  const ignore = [...asArray(config.ignore), ...asArray(options.ignore)];
  const maxFileBytes = Number(options.maxFileBytes) > 0
    ? Number(options.maxFileBytes)
    : Number(config.maxFileBytes) > 0
      ? Number(config.maxFileBytes)
      : DEFAULT_MAX_FILE_BYTES;
  const gitignore = options.gitignore !== undefined ? !!options.gitignore : config.gitignore !== undefined ? !!config.gitignore : true;

  const scanned = scan(root, { gitignore, include, exclude, ignore, maxFileBytes });
  const skipped = scanned.skipped;

  const entries = [];
  for (const file of scanned.files) {
    let raw;
    try {
      raw = fs.readFileSync(file.abs, 'utf8');
    } catch {
      skipped.unreadable += 1;
      continue;
    }
    raw = raw.replace(/^\uFEFF/, '');
    let content = raw;
    let redacted = null;
    let hits = 0;
    if (redact) {
      const report = redactText(raw, { fileName: file.path });
      content = report.text;
      hits = report.total;
      if (hits > 0) redacted = report.hits;
    }
    entries.push({
      path: file.path,
      abs: file.abs,
      bytes: file.bytes,
      content,
      tokens: estimateTokens(content),
      language: languageOf(file.path),
      redacted,
      redactedCount: hits,
      truncated: false,
    });
  }

  const ranked = rankFiles(entries, focus);

  // Optional explicit whitelist (web UI checkboxes): only these may be packed.
  let allowed = null;
  const whitelistGiven = Array.isArray(options.selectedPaths);
  if (whitelistGiven) {
    allowed = new Set();
    for (const p of options.selectedPaths) {
      const norm = String(p).replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
      if (norm.split('/').includes('..')) continue;
      allowed.add(norm);
    }
  }

  const candidates = whitelistGiven ? ranked.filter((entry) => allowed.has(entry.path)) : [...ranked];
  const selected = [];
  const omitted = [];

  if (budget <= 0) {
    for (const entry of candidates) selected.push(entry);
  } else {
    // Greedy fill in ranked order. A file that does not fit is skipped and
    // smaller, lower-ranked files still get a chance to use the leftover
    // budget. Tree growth is charged as files are added.
    const HEADER_COST = 70; // header, trailer, margins
    const FILE_OVERHEAD = 18; // heading + fences
    let used = HEADER_COST;
    let treeCost = 0;
    const rejected = [];
    for (const entry of candidates) {
      const nextTreeCost = estimateTokens(renderTree([...selected, entry].map((s) => s.path)));
      const cost = entry.tokens + FILE_OVERHEAD + (nextTreeCost - treeCost);
      if (used + cost <= budget) {
        selected.push(entry);
        used += cost;
        treeCost = nextTreeCost;
      } else {
        rejected.push(entry);
      }
    }
    // Nothing fit: keep the best-ranked file, truncated to the available room.
    if (selected.length === 0 && rejected.length > 0) {
      const entry = rejected.shift();
      const room = budget - HEADER_COST - FILE_OVERHEAD - estimateTokens(renderTree([entry.path]));
      if (room > 60) {
        const charBudget = Math.max(160, Math.floor((room - 24) * 4));
        const { text } = truncateText(entry.content, charBudget);
        if (text.trim().length > 0) {
          const removedTokens = Math.max(0, estimateTokens(entry.content) - estimateTokens(text));
          const clipped = { ...entry, content: text.trimEnd() + TRUNCATION_NOTE(removedTokens), truncated: true };
          clipped.tokens = estimateTokens(clipped.content);
          selected.push(clipped);
        }
      }
    }
    for (const entry of rejected) {
      omitted.push({ path: entry.path, tokens: entry.tokens, reason: 'budget' });
    }
  }

  // Build result + render, then enforce the budget against the real estimate.
  const buildResult = () => {
    let redactedTotal = 0;
    let truncatedCount = 0;
    for (const entry of selected) {
      redactedTotal += entry.redactedCount || 0;
      if (entry.truncated) truncatedCount += 1;
    }
    const selectedPaths = new Set(selected.map((s) => s.path));
    const reasonFor = (entry) => {
      if (selectedPaths.has(entry.path)) return 'packed';
      if (whitelistGiven && !allowed.has(entry.path)) return 'deselected';
      const hit = omitted.find((o) => o.path === entry.path);
      return hit ? 'budget' : 'not-selected';
    };
    const result = {
      root,
      rootName: scanned.name,
      format,
      focus,
      budget: budget > 0 ? budget : 0,
      redact,
      gitignore,
      tree: renderTree(selected.map((s) => s.path)),
      files: selected.map((entry) => ({
        path: entry.path,
        language: entry.language,
        tokens: entry.tokens,
        bytes: entry.bytes,
        truncated: !!entry.truncated,
        redacted: entry.redacted || null,
        role: entry.role,
        score: entry.score,
        content: entry.content,
      })),
      allFiles: ranked.map((entry) => ({
        path: entry.path,
        bytes: entry.bytes,
        tokens: entry.tokens,
        role: entry.role,
        score: entry.score,
        relevance: entry.relevance || 0,
        packed: selectedPaths.has(entry.path),
        reason: reasonFor(entry),
      })),
      omitted: omitted.map((o) => ({ ...o })),
      skipped,
      stats: {
        packedFiles: selected.length,
        scannedFiles: ranked.length,
        totalTokens: 0,
        redacted: redactedTotal,
        omitted: omitted.length,
        truncated: truncatedCount,
        budget: budget > 0 ? budget : 0,
      },
    };
    return result;
  };

  let result = buildResult();
  let rendered = renderDocument(result);

  // Fit the rendered estimate to the budget: drop the lowest-ranked files,
  // and when a single file remains, trim its content instead of dropping it.
  let guard = 0;
  while (budget > 0 && rendered.totalTokens > budget && selected.length > 0 && guard < 200) {
    guard += 1;
    if (selected.length > 1) {
      const dropped = selected.pop();
      omitted.unshift({ path: dropped.path, tokens: dropped.tokens, reason: 'budget' });
    } else {
      const cur = selected[0];
      const over = rendered.totalTokens - budget;
      // Cut enough to cover the overflow plus the truncation note itself (~14 tokens).
      const keepChars = cur.content.length - Math.ceil((over + 24) * 4.2);
      if (keepChars < 80) {
        selected.pop();
        omitted.unshift({ path: cur.path, tokens: cur.tokens, reason: 'budget' });
      } else {
        const kept = cur.content.slice(0, keepChars).replace(/\n[^\n]*$/, '');
        const removedTokens = Math.max(0, estimateTokens(cur.content) - estimateTokens(kept));
        const clipped = { ...cur, content: kept + TRUNCATION_NOTE(removedTokens), truncated: true };
        clipped.tokens = estimateTokens(clipped.content);
        selected[0] = clipped;
      }
    }
    result = buildResult();
    rendered = renderDocument(result);
  }

  const payload = JSON.stringify(result);
  const bytes = Buffer.byteLength(rendered.text, 'utf8');
  result.stats.bytes = bytes;
  result.stats.payloadFiles = payload ? result.files.length : 0;
  return { text: rendered.text, result: { ...result, bytes } };
}

module.exports = { pack, normalizeFormat, readConfig, truncateText, FORMATS, CONFIG_FILE, TRUNCATION_NOTE };
