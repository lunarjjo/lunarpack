'use strict';

/**
 * Ignore rules: a small, dependency-free implementation of the gitignore
 * subset that matters for packing repositories.
 *
 * Supported: comments, blank lines, trailing-slash directory rules, leading
 * slash anchors, `*`, `?`, `[abc]` classes, `**`, and `!` negation.
 * A pattern without a slash matches a name at any depth; a pattern with a
 * slash is anchored to the repository root.
 */

const DEFAULT_IGNORED_DIRS = new Set([
  '.git', '.hg', '.svn',
  'node_modules', 'bower_components', 'jspm_packages',
  'dist', 'build', 'out', 'target', 'coverage', '.nyc_output',
  '.next', '.nuxt', '.svelte-kit', '.astro', '.turbo', '.parcel-cache',
  '.venv', 'venv', 'env', '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache',
  '.tox', '.nox', '.eggs', 'vendor', 'Pods', 'DerivedData',
  '.idea', '.gradle', '.dart_tool', '.pub-cache', '.cache', '.yarn', '.pnpm-store',
  '.terraform', '.serverless', 'tmp',
]);

const DEFAULT_LOCKFILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock',
  'cargo.lock', 'poetry.lock', 'pipfile.lock', 'composer.lock', 'gemfile.lock',
  'go.sum', 'flake.lock', 'packages.lock.json', 'mix.lock', 'pubspec.lock',
  'uv.lock', 'podfile.lock', 'gradle.lockfile',
]);

const DEFAULT_BINARY_EXT = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'icns', 'tif', 'tiff', 'avif', 'psd',
  'pdf', 'eps', 'ai', 'sketch', 'fig',
  'zip', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'tar', 'zst', 'lz4',
  'exe', 'dll', 'so', 'dylib', 'bin', 'dat', 'o', 'a', 'lib', 'obj', 'class', 'jar', 'war',
  'apk', 'aab', 'ipa', 'deb', 'rpm', 'dmg', 'iso', 'img', 'msi',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'mp3', 'mp4', 'wav', 'flac', 'ogg', 'm4a', 'mov', 'avi', 'mkv', 'webm', 'opus',
  'sqlite', 'sqlite3', 'db', 'mdb', 'pyc', 'pyo', 'pyd', 'wasm',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'epub', 'mobi',
]);

function escapeRe(ch) {
  return /[.*+?^${}()|[\]\\]/.test(ch) ? '\\' + ch : ch;
}

/** Translate a glob (no leading `!`, no trailing `/`) into a regex source. */
function globToSource(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '\\' && i + 1 < glob.length) {
      i += 1;
      re += escapeRe(glob[i]);
    } else if (c === '*') {
      if (glob[i + 1] === '*') {
        // Collapse runs of `*` into one `**`.
        while (glob[i + 1] === '*') i += 1;
        if (glob[i + 1] === '/') {
          i += 1;
          re += '(?:.*/)?';
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if (c === '[') {
      const end = glob.indexOf(']', i + 1);
      if (end === -1) {
        re += '\\[';
      } else {
        let cls = glob.slice(i + 1, end);
        if (cls[0] === '!') cls = '^' + cls.slice(1);
        re += '[' + cls.replace(/\\/g, '\\\\') + ']';
        i = end;
      }
    } else {
      re += escapeRe(c);
    }
  }
  return re;
}

/** Compile one gitignore line. Returns null for blank/comment lines. */
function compileRule(rawLine) {
  let line = rawLine.replace(/\r$/, '');
  // Unescaped trailing spaces are ignored.
  line = line.replace(/(?<!\\) +$/, '');
  if (!line || line.startsWith('#')) return null;
  let negated = false;
  if (line.startsWith('!')) {
    negated = true;
    line = line.slice(1);
  } else if (line.startsWith('\\#') || line.startsWith('\\!')) {
    line = line.slice(1);
  }
  let dirOnly = false;
  if (line.endsWith('/') && line.length > 1) {
    dirOnly = true;
    line = line.replace(/\/+$/, '');
  }
  if (!line) return null;
  const anchored = line.includes('/');
  if (line.startsWith('/')) line = line.slice(1);
  const body = globToSource(line);
  // Everything below a matched directory is ignored too.
  const suffix = '(?:/.*)?$';
  const regex = new RegExp(anchored || line.startsWith('/') ? '^' + body + suffix : '(?:^|/)' + body + suffix);
  return { negated, dirOnly, regex, source: rawLine };
}

/**
 * Build an ignore predicate from inline patterns plus the repository's root
 * `.gitignore` (when enabled).
 */
function createIgnore(root, options = {}) {
  const gitignore = options.gitignore !== false;
  const lines = [];
  if (options.extra && options.extra.length) lines.push(...options.extra);
  if (gitignore && options.readGitignore !== false) {
    try {
      const fs = require('node:fs');
      const text = fs.readFileSync(require('node:path').join(root, '.gitignore'), 'utf8');
      lines.push(...text.split('\n'));
    } catch {
      /* no .gitignore — fine */
    }
  }
  const rules = [];
  for (const line of lines) {
    const rule = compileRule(String(line));
    if (rule) rules.push(rule);
  }
  return function ignores(relPath, isDir) {
    const rel = relPath.replace(/^\/+/, '');
    let ignored = false;
    for (const rule of rules) {
      if (rule.dirOnly && !isDir) {
        // A directory-only rule can still match an ancestor of a file.
        const idx = rel.lastIndexOf('/');
        if (idx === -1) continue;
        if (!rule.regex.test(rel.slice(0, idx))) continue;
      } else if (!rule.regex.test(rel)) {
        continue;
      }
      ignored = !rule.negated;
    }
    return ignored;
  };
}

/** Does `relPath` match an `--include` glob? (`*.ts`, `src/**`, `docs/guide.md`) */
function matchesGlob(pattern, relPath) {
  const glob = String(pattern).replace(/^\.\//, '').replace(/^\/+/, '');
  if (!glob) return false;
  const anchored = glob.includes('/');
  const body = globToSource(glob);
  const regex = new RegExp(anchored ? '^' + body + '$' : '(?:^|/)' + body + '$');
  return regex.test(relPath);
}

function extOf(filePath) {
  const base = filePath.split('/').pop();
  const idx = base.lastIndexOf('.');
  return idx <= 0 ? '' : base.slice(idx + 1).toLowerCase();
}

function isDefaultBinaryExt(filePath) {
  return DEFAULT_BINARY_EXT.has(extOf(filePath));
}

function isDefaultLockFile(filePath) {
  const base = filePath.split('/').pop().toLowerCase();
  return DEFAULT_LOCKFILES.has(base);
}

function isMinified(filePath) {
  const base = filePath.split('/').pop().toLowerCase();
  return /\.min\.(js|mjs|cjs|css)$/.test(base) || base.endsWith('.map') || base.endsWith('.d.ts.map');
}

/** `.env` files hold secrets; `.env.example` & friends are safe templates. */
function isEnvFile(filePath) {
  const base = filePath.split('/').pop();
  const lower = base.toLowerCase();
  if (lower === '.env') return true;
  if (lower.startsWith('.env.')) {
    return !/\.(example|sample|template|dist|defaults)$/.test(lower);
  }
  if (lower.endsWith('.env')) {
    return !/(example|sample|template)\.env$/.test(lower);
  }
  return false;
}

module.exports = {
  DEFAULT_IGNORED_DIRS,
  DEFAULT_LOCKFILES,
  DEFAULT_BINARY_EXT,
  compileRule,
  createIgnore,
  matchesGlob,
  globToSource,
  extOf,
  isDefaultBinaryExt,
  isDefaultLockFile,
  isMinified,
  isEnvFile,
};
