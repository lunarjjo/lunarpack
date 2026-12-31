'use strict';

/**
 * Local web playground server: `lunarpack serve [path]`.
 * Static UI + one packing endpoint. Binds 127.0.0.1 by default; file access
 * is confined to the root directory given at start-up.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pack, normalizeFormat } = require('./pack');
const { parseBudget } = require('./tokens');

const WEB_DIR = path.join(__dirname, '..', 'web');
const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
};

const DEFAULT_BUDGET = 32000;
const BUDGET_PRESETS = [8000, 16000, 32000, 64000, 128000, 200000, 0];
const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const err = new Error('Request body too large.');
        err.status = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', (err) => reject(err));
  });
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function normalizePackInput(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const focus = input.focus == null ? '' : String(input.focus);
  if (focus.length > 500) throw badRequest('focus is too long (max 500 characters).');

  let budget = DEFAULT_BUDGET;
  if (input.budget !== undefined && input.budget !== null && input.budget !== '') {
    const parsed = parseBudget(input.budget);
    if (parsed === null) throw badRequest('budget must be a token count like 32000, "32k", or 0 for unlimited.');
    budget = parsed;
  }

  let format;
  try {
    format = normalizeFormat(input.format, 'markdown');
  } catch (err) {
    throw badRequest(err.message);
  }

  const redact = input.redact === undefined ? true : !!input.redact;

  let include = null;
  if (input.include !== undefined && input.include !== null) {
    if (!Array.isArray(input.include)) throw badRequest('include must be an array of relative paths.');
    if (input.include.length > 20000) throw badRequest('include list is too long.');
    include = input.include.map((p) => String(p));
  }

  return { focus, budget, format, redact, include };
}

function createServer(options = {}) {
  const root = path.resolve(options.root || '.');
  const webDir = options.webDir || WEB_DIR;

  const server = http.createServer(async (req, res) => {
    try {
      const method = req.method || 'GET';
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = url.pathname;

      if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
        sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, HEAD, POST' });
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        const entry = STATIC_FILES[pathname];
        if (entry) {
          fs.readFile(path.join(webDir, entry[0]), (err, data) => {
            if (err) {
              sendJson(res, 500, { error: 'UI assets are missing.' });
              return;
            }
            res.writeHead(200, {
              'Content-Type': entry[1],
              'Content-Length': data.length,
              'Cache-Control': 'no-store',
            });
            res.end(method === 'HEAD' ? undefined : data);
          });
          return;
        }
        if (pathname === '/api/info') {
          sendJson(res, 200, {
            name: 'lunarpack',
            version: require('../package.json').version,
            root: path.basename(root),
            defaults: { budget: DEFAULT_BUDGET, format: 'markdown', redact: true },
            formats: ['markdown', 'xml', 'plain', 'json'],
            budgetPresets: BUDGET_PRESETS,
          });
          return;
        }
        sendJson(res, 404, { error: 'Not found.' });
        return;
      }

      // POST
      if (pathname !== '/api/pack') {
        sendJson(res, 404, { error: 'Not found.' });
        return;
      }
      let raw;
      try {
        raw = await readBody(req);
      } catch (err) {
        sendJson(res, err.status || 400, { error: err.message });
        return;
      }
      let parsed;
      try {
        parsed = raw.trim() ? JSON.parse(raw) : {};
      } catch {
        throw badRequest('Request body must be valid JSON.');
      }
      const input = normalizePackInput(parsed);

      const { text, result } = pack({
        root,
        focus: input.focus,
        budget: input.budget,
        format: input.format,
        redact: input.redact,
        selectedPaths: input.include,
      });

      sendJson(res, 200, {
        text,
        result: {
          rootName: result.rootName,
          focus: result.focus,
          budget: result.budget,
          format: result.format,
          redact: result.redact,
          tree: result.tree,
          stats: { ...result.stats, bytes: result.bytes },
          files: result.allFiles,
          omitted: result.omitted,
          skipped: result.skipped,
        },
      }, {
        'X-Lunarpack-Files': String(result.stats.packedFiles),
        'X-Lunarpack-Tokens': String(result.stats.totalTokens),
      });
    } catch (err) {
      const status = err && Number.isInteger(err.status) ? err.status : 500;
      sendJson(res, status, { error: err && err.message ? err.message : 'Internal error.' });
    }
  });

  return server;
}

/** Start the server and resolve with the actual address. */
function startServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = options.port === undefined || options.port === null ? 4173 : Number(options.port);
  const server = createServer({ root: options.root, webDir: options.webDir });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve({ server, port: address.port, host, url: `http://${host}:${address.port}` });
    });
  });
}

module.exports = { createServer, startServer, normalizePackInput, DEFAULT_BUDGET, BUDGET_PRESETS };
