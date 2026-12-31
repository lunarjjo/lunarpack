'use strict';

/**
 * Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0).
 *
 * Tools:
 *   pack_repository  pack a repo (optionally focused + budgeted) into one text
 *   list_files       ranked file list with token counts
 *   pack_tree        compact file tree
 *
 * Everything is restricted to the root directory the server was started in
 * (or `--root`): a `path` argument may point to a subdirectory of the root,
 * never outside it.
 */

const path = require('node:path');
const fs = require('node:fs');
const { pack, normalizeFormat } = require('./pack');
const { scan } = require('./walk');
const { formatTokens } = require('./tokens');
const { renderTree } = require('./render');

const SERVER_NAME = 'lunarpack';
const DEFAULT_PROTOCOL = '2025-06-18';

function toolDefinitions() {
  return [
    {
      name: 'pack_repository',
      description: 'Pack a repository into one clean, secret-free context document (markdown, xml, plain or json), ranked by relevance to an optional focus query and fitted to a token budget.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Subdirectory inside the served root (default: root).' },
          focus: { type: 'string', description: 'What the context is for, e.g. "auth flow" or "payment retry". Ranks relevant files first.' },
          budget: { type: 'integer', description: 'Token budget (0 = unlimited).' },
          format: { type: 'string', enum: ['markdown', 'xml', 'plain', 'json'], description: 'Output format (default markdown).' },
          redact: { type: 'boolean', description: 'Redact secrets before packing (default true).' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'list_files',
      description: 'List the text files lunarpack would consider, ranked by relevance to an optional focus query, with token counts.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Subdirectory inside the served root (default: root).' },
          focus: { type: 'string', description: 'Optional focus query for ranking.' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'pack_tree',
      description: 'Return the compact file tree of the repository (or a subdirectory).',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Subdirectory inside the served root (default: root).' },
        },
        additionalProperties: false,
      },
    },
  ];
}

function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveTarget(root, requested) {
  const absRoot = path.resolve(root);
  const target = requested ? path.resolve(absRoot, String(requested)) : absRoot;
  if (!isInside(absRoot, target)) return { error: 'Path escapes the served root.' };
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    return { error: 'Path not found.' };
  }
  if (!stat.isDirectory()) return { error: 'Path is not a directory.' };
  return { target };
}

function runTool(root, name, args) {
  const input = args && typeof args === 'object' ? args : {};
  const resolved = resolveTarget(root, input.path);
  if (resolved.error) return { text: resolved.error, isError: true };

  if (name === 'pack_repository') {
    try {
      const format = normalizeFormat(input.format, 'markdown');
      const budget = input.budget === undefined || input.budget === null ? 0 : Number(input.budget);
      if (!Number.isFinite(budget) || budget < 0) return { text: 'budget must be a non-negative number.', isError: true };
      const { text, result } = pack({
        root: resolved.target,
        focus: input.focus ? String(input.focus) : '',
        budget: Math.floor(budget),
        format,
        redact: input.redact !== false,
      });
      return { text, isError: false, stats: result.stats };
    } catch (err) {
      return { text: `pack failed: ${err.message}`, isError: true };
    }
  }

  if (name === 'list_files') {
    const focus = input.focus ? String(input.focus) : '';
    // Reuse pack to get ranking without paying for content rendering.
    const { result } = pack({ root: resolved.target, focus, budget: 0, format: 'plain', redact: true });
    const lines = result.allFiles.map((f, i) => {
      const score = focus ? `  score ${f.score}` : '';
      return `${String(i + 1).padStart(3)}. ${f.path}  ~${formatTokens(f.tokens)} tokens · ${f.role}${score}`;
    });
    const header = `${result.allFiles.length} files in ${result.rootName}${focus ? ` · focus "${focus}"` : ''}`;
    return { text: lines.length ? header + '\n' + lines.join('\n') : header, isError: false };
  }

  if (name === 'pack_tree') {
    const scanned = scan(resolved.target, {});
    return {
      text: renderTree(scanned.files.map((f) => f.path)) || '(empty)',
      isError: false,
    };
  }

  return { text: `Unknown tool: ${name}`, isError: true };
}

function handleRequest(root, message) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return { jsonrpc: '2.0', id: message && message.id !== undefined ? message.id : null, error: { code: -32600, message: 'Invalid Request' } };
  }
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (method.startsWith('notifications/')) return null;

  if (method === 'initialize') {
    const protocolVersion = params && typeof params.protocolVersion === 'string' ? params.protocolVersion : DEFAULT_PROTOCOL;
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false }, logging: {} },
        serverInfo: { name: SERVER_NAME, version: require('../package.json').version },
        instructions: 'Pack repositories into clean, secret-free context. Call pack_repository with a focus and a token budget to pull the most relevant files.',
      },
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: toolDefinitions() } };
  if (method === 'tools/call') {
    const name = params && params.name;
    const args = params && params.arguments;
    if (typeof name !== 'string') {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Invalid params: tool name is required.' } };
    }
    const output = runTool(root, name, args);
    const content = [{ type: 'text', text: output.text }];
    if (output.isError) {
      return { jsonrpc: '2.0', id, result: { content, isError: true } };
    }
    const result = { content, isError: false };
    if (output.stats) result._meta = { stats: output.stats };
    return { jsonrpc: '2.0', id, result };
  }
  if (method === 'resources/list') return { jsonrpc: '2.0', id, result: { resources: [] } };
  if (method === 'prompts/list') return { jsonrpc: '2.0', id, result: { prompts: [] } };
  if (isNotification) return null;
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

/**
 * Attach the MCP server to streams. Returns a promise that resolves when the
 * input stream ends.
 */
function createMcpServer({ root, input, output }) {
  const absRoot = path.resolve(root || '.');
  const out = output || process.stdout;
  let buffer = '';
  let chain = Promise.resolve();

  function writeResponse(response) {
    if (!response) return;
    out.write(JSON.stringify(response) + '\n');
  }

  input.setEncoding('utf8');
  input.on('data', (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        writeResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
        continue;
      }
      chain = chain.then(() => {
        let response;
        try {
          response = handleRequest(absRoot, message);
        } catch (err) {
          response = message && message.id !== undefined
            ? { jsonrpc: '2.0', id: message.id, error: { code: -32603, message: `Internal error: ${err.message}` } }
            : null;
        }
        writeResponse(response);
      });
    }
  });

  return new Promise((resolve) => {
    input.on('end', () => {
      chain.then(() => resolve());
    });
    input.on('close', () => {
      chain.then(() => resolve());
    });
  });
}

/** Start the stdio MCP server on the current process. */
function startMcp(root) {
  process.stdin.resume();
  return createMcpServer({ root, input: process.stdin, output: process.stdout });
}

module.exports = { createMcpServer, startMcp, handleRequest, runTool, toolDefinitions, SERVER_NAME };
