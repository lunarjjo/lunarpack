'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** Create a throwaway directory populated with `files` (relPath -> string|Buffer). */
function makeRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lunarpack-test-'));
  for (const [rel, content] of Object.entries(files || {})) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return dir;
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

const GITHUB_TOKEN = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
const STRIPE_KEY = 'sk_live_' + '1234567890abcdefghijkl';
const AWS_KEY = 'AKIA' + 'IOSFODNN7EXAMPLE';

/** A small realistic repository used across tests. */
function demoFiles(overrides) {
  const files = {
    'README.md': '# Demo\n\nA tiny demo repo about payment retry logic and greetings.\n',
    'package.json': '{\n  "name": "demo",\n  "version": "1.0.0",\n  "scripts": { "test": "node --test" }\n}\n',
    'src/payment.js': [
      'function retryPayment(order) {',
      '  // retry payment with exponential backoff',
      '  return backoff(() => charge(order));',
      '}',
      '',
      'const apiKey = "' + STRIPE_KEY + '";',
      'const cfg = { password: "hunter2hunter2hunter2" };',
      'const token = getToken();',
      '',
    ].join('\n'),
    'src/greet.js': 'export function greet(name) {\n  return "hello " + name;\n}\n',
    'src/payment.test.js': 'test("payment retry", () => {\n  expect(retryPayment).toBeDefined();\n});\n',
    '.gitignore': 'node_modules/\ndist/\nsecret.txt\n',
    'secret.txt': GITHUB_TOKEN + '\n',
    'node_modules/junk/index.js': 'module.exports = 1;\n',
    '.env': 'API_KEY=abc123def456ghi789\nDB_PASSWORD=supersecretpassword\n',
    '.env.example': 'API_KEY=your_key_here\n',
    'logo.gif': Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 1, 0]),
  };
  return Object.assign(files, overrides || {});
}

/** Collect a readable stream's full text. */
function readStream(stream) {
  return new Promise((resolve, reject) => {
    let text = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => { text += chunk; });
    stream.on('end', () => resolve(text));
    stream.on('error', reject);
  });
}

/** A writable stream that discards output and resolves `waitFor` on written lines. */
function lineCollector() {
  const lines = [];
  const waiters = [];
  return {
    lines,
    write(chunk) {
      for (const line of String(chunk).split('\n')) {
        if (!line.trim()) continue;
        lines.push(JSON.parse(line));
      }
      while (waiters.length && waiters[0].count <= lines.length) {
        waiters.shift().resolve();
      }
      return true;
    },
    waitFor(count, timeoutMs = 4000) {
      if (lines.length >= count) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${count} lines (got ${lines.length})`)), timeoutMs);
        waiters.push({ count, resolve: () => { clearTimeout(timer); resolve(); } });
      });
    },
  };
}

module.exports = { makeRepo, cleanup, demoFiles, readStream, lineCollector, GITHUB_TOKEN, STRIPE_KEY, AWS_KEY };
