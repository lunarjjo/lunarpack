'use strict';

/**
 * Deterministic repository scanner. Lists candidate text files while skipping
 * noise (dependencies, build output, binaries, lockfiles, `.env` secrets,
 * minified bundles, oversized files) and honoring `.gitignore`.
 */

const fs = require('node:fs');
const path = require('node:path');
const {
  DEFAULT_IGNORED_DIRS,
  createIgnore,
  matchesGlob,
  isDefaultBinaryExt,
  isDefaultLockFile,
  isMinified,
  isEnvFile,
} = require('./ignore');

const DEFAULT_MAX_FILE_BYTES = 256 * 1024;

function emptySkipped() {
  return {
    ignored: 0,
    excluded: 0,
    binary: 0,
    tooLarge: 0,
    lockfile: 0,
    envFile: 0,
    minified: 0,
    unreadable: 0,
  };
}

function looksBinary(absPath) {
  let fd;
  try {
    fd = fs.openSync(absPath, 'r');
    const buf = Buffer.alloc(8192);
    const read = fs.readSync(fd, buf, 0, buf.length, 0);
    for (let i = 0; i < read; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } catch {
    return true;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
}

/**
 * Scan `root` for text files.
 * @param {string} root absolute or relative directory
 * @param {object} options
 * @param {boolean} [options.gitignore=true] honor root .gitignore
 * @param {string[]} [options.include] only files matching one of these globs
 * @param {string[]} [options.exclude] extra ignore patterns
 * @param {string[]} [options.ignore] additional gitignore-style patterns
 * @param {number} [options.maxFileBytes]
 */
function scan(root, options = {}) {
  const absRoot = path.resolve(root);
  const maxFileBytes = Number.isFinite(options.maxFileBytes) && options.maxFileBytes > 0
    ? options.maxFileBytes
    : DEFAULT_MAX_FILE_BYTES;
  const include = (options.include || []).map(String).filter(Boolean);
  const ignore = createIgnore(absRoot, {
    gitignore: options.gitignore !== false,
    extra: [...(options.exclude || []), ...(options.ignore || [])],
  });

  const files = [];
  const skipped = emptySkipped();

  function walkDir(absDir, relDir) {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      skipped.unreadable += 1;
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const rel = relDir ? relDir + '/' + entry.name : entry.name;
      const abs = path.join(absDir, entry.name);
      if (entry.isSymbolicLink()) {
        skipped.ignored += 1;
        continue;
      }
      if (entry.isDirectory()) {
        if (DEFAULT_IGNORED_DIRS.has(entry.name) || ignore(rel, true)) {
          skipped.ignored += 1;
          continue;
        }
        walkDir(abs, rel);
        continue;
      }
      if (!entry.isFile()) continue;

      const explicit = include.length > 0 && include.some((pattern) => matchesGlob(pattern, rel));
      if (ignore(rel, false)) {
        if (!explicit) {
          skipped.ignored += 1;
          continue;
        }
      }
      if (include.length > 0 && !explicit) {
        skipped.excluded += 1;
        continue;
      }
      if (isEnvFile(rel) && !explicit) {
        skipped.envFile += 1;
        continue;
      }
      if (isDefaultLockFile(entry.name) && !explicit) {
        skipped.lockfile += 1;
        continue;
      }
      if (isMinified(rel) && !explicit) {
        skipped.minified += 1;
        continue;
      }
      if (isDefaultBinaryExt(rel) && !explicit) {
        skipped.binary += 1;
        continue;
      }
      let stat;
      try {
        stat = fs.statSync(abs);
      } catch {
        skipped.unreadable += 1;
        continue;
      }
      if (stat.size > maxFileBytes) {
        skipped.tooLarge += 1;
        continue;
      }
      if (stat.size === 0) continue;
      if (looksBinary(abs)) {
        skipped.binary += 1;
        continue;
      }
      files.push({ path: rel, abs, bytes: stat.size });
    }
  }

  walkDir(absRoot, '');
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { root: absRoot, name: path.basename(absRoot), files, skipped };
}

module.exports = { scan, looksBinary, DEFAULT_MAX_FILE_BYTES, emptySkipped };
