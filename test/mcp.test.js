'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { createMcpServer, handleRequest } = require('../src/mcp');
const { makeRepo, cleanup, demoFiles, lineCollector, STRIPE_KEY } = require('./helpers');

test('createMcpServer speaks newline-delimited JSON-RPC', async () => {
  const dir = makeRepo(demoFiles());
  const input = new PassThrough();
  const collector = lineCollector();
  const done = createMcpServer({ root: dir, input, output: collector });
  const send = (obj) => input.write(JSON.stringify(obj) + '\n');
  try {
    send({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
    });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'pack_repository', arguments: { focus: 'payment retry', budget: 400 } } });
    send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_files', arguments: { focus: 'payment' } } });
    send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'pack_tree', arguments: {} } });
    send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'does_not_exist', arguments: {} } });
    send({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'pack_repository', arguments: { path: '../../etc' } } });
    send({ jsonrpc: '2.0', id: 8, method: 'ping' });
    send({ jsonrpc: '2.0', id: 9, method: 'nope/nope' });
    input.write('{ not json }\n');

    await collector.waitFor(10);
    input.end();
    await done;

    const byId = new Map(collector.lines.map((line) => [line.id, line]));
    assert.equal(collector.lines.length, 10);
    assert.ok(collector.lines.every((line) => line.jsonrpc === '2.0'));

    const init = byId.get(1).result;
    assert.equal(init.protocolVersion, '2025-06-18');
    assert.equal(init.serverInfo.name, 'lunarpack');
    assert.ok(init.capabilities.tools);
    assert.ok(typeof init.instructions === 'string');

    const tools = byId.get(2).result.tools;
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['list_files', 'pack_repository', 'pack_tree']);
    const packTool = tools.find((t) => t.name === 'pack_repository');
    assert.ok(packTool.inputSchema.properties.focus);
    assert.ok(packTool.inputSchema.properties.budget);

    const packed = byId.get(3).result;
    assert.equal(packed.isError, false);
    const packedText = packed.content[0].text;
    assert.ok(packedText.startsWith('# lunarpack context — '));
    assert.ok(packedText.includes('src/payment.js'));
    assert.ok(!packedText.includes(STRIPE_KEY));
    assert.ok(packedText.includes('[REDACTED:stripe-key]'));
    assert.ok(packed._meta.stats.totalTokens <= 400);
    assert.ok(packed._meta.stats.packedFiles >= 1);

    const list = byId.get(4).result;
    assert.equal(list.isError, false);
    assert.match(list.content[0].text, /files in .+ · focus "payment"/);
    assert.ok(list.content[0].text.indexOf('src/payment.js') < list.content[0].text.indexOf('src/greet.js'));

    const tree = byId.get(5).result;
    assert.equal(tree.isError, false);
    assert.ok(tree.content[0].text.includes('src/'));
    assert.ok(tree.content[0].text.includes('payment.js'));

    const unknownTool = byId.get(6).result;
    assert.equal(unknownTool.isError, true);
    assert.match(unknownTool.content[0].text, /Unknown tool/);

    const escape = byId.get(7).result;
    assert.equal(escape.isError, true);
    assert.match(escape.content[0].text, /escapes the served root/);

    assert.deepEqual(byId.get(8).result, {});
    assert.equal(byId.get(9).error.code, -32601);
    const parseError = collector.lines.find((line) => line.id === null);
    assert.equal(parseError.error.code, -32700);
  } finally {
    cleanup(dir);
  }
});

test('handleRequest validates envelopes', () => {
  const bad = handleRequest('/tmp', { jsonrpc: '1.0', id: 5, method: 'ping' });
  assert.equal(bad.error.code, -32600);
  const notif = handleRequest('/tmp', { jsonrpc: '2.0', method: 'notifications/cancelled' });
  assert.equal(notif, null);
  const missingName = handleRequest('/tmp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: {} });
  assert.equal(missingName.error.code, -32602);
  const prompts = handleRequest('/tmp', { jsonrpc: '2.0', id: 1, method: 'prompts/list' });
  assert.deepEqual(prompts.result.prompts, []);
  const resources = handleRequest('/tmp', { jsonrpc: '2.0', id: 1, method: 'resources/list' });
  assert.deepEqual(resources.result.resources, []);
});

test('pack_repository validates budget and reports errors as tool results', async () => {
  const dir = makeRepo(demoFiles());
  const input = new PassThrough();
  const collector = lineCollector();
  const done = createMcpServer({ root: dir, input, output: collector });
  try {
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'pack_repository', arguments: { budget: -5 } } }) + '\n');
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'pack_repository', arguments: { format: 'pdf' } } }) + '\n');
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'pack_repository', arguments: { path: 'missing-dir' } } }) + '\n');
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_files', arguments: { path: 'README.md' } } }) + '\n');
    await collector.waitFor(4);
    input.end();
    await done;
    const byId = new Map(collector.lines.map((line) => [line.id, line]));
    assert.equal(byId.get(1).result.isError, true);
    assert.match(byId.get(1).result.content[0].text, /budget/);
    assert.equal(byId.get(2).result.isError, true);
    assert.match(byId.get(2).result.content[0].text, /Unknown format/);
    assert.equal(byId.get(3).result.isError, true);
    assert.match(byId.get(3).result.content[0].text, /Path not found/);
    assert.equal(byId.get(4).result.isError, true);
    assert.match(byId.get(4).result.content[0].text, /not a directory/);
  } finally {
    cleanup(dir);
  }
});

test('MCP server resolves subdirectories inside the root', async () => {
  const dir = makeRepo(demoFiles());
  const input = new PassThrough();
  const collector = lineCollector();
  const done = createMcpServer({ root: dir, input, output: collector });
  try {
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'pack_tree', arguments: { path: 'src' } } }) + '\n');
    input.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'pack_repository', arguments: { path: 'src', budget: 300, format: 'plain' } } }) + '\n');
    await collector.waitFor(2);
    input.end();
    await done;
    const byId = new Map(collector.lines.map((line) => [line.id, line]));
    assert.equal(byId.get(1).result.content[0].text, 'greet.js\npayment.js\npayment.test.js');
    assert.ok(byId.get(2).result.content[0].text.startsWith('LUNARPACK CONTEXT — src'));
    assert.ok(byId.get(2).result._meta.stats.totalTokens <= 300);
  } finally {
    cleanup(dir);
  }
});
