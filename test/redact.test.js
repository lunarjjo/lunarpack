'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { redact, redactEnv, looksLikeSecret, isEnvFileName, MARKER } = require('../src/redact');
const { GITHUB_TOKEN, STRIPE_KEY, AWS_KEY } = require('./helpers');

test('marker format is stable', () => {
  assert.equal(MARKER('github-token'), '[REDACTED:github-token]');
});

test('GitHub tokens are redacted', () => {
  const out = redact(`const token = "${GITHUB_TOKEN}";`);
  assert.ok(!out.text.includes(GITHUB_TOKEN));
  assert.equal(out.text, 'const token = "[REDACTED:github-token]";');
  assert.deepEqual(out.hits, { 'github-token': 1 });
  assert.equal(out.total, 1);

  const pat = 'github_pat_' + '11ABCDEFG0123456789_abcdefghijklmnop';
  const out2 = redact(`GH=${pat}`);
  assert.ok(!out2.text.includes(pat));
  assert.equal(out2.hits['github-token'], 1);
});

test('AWS access keys are redacted', () => {
  const out = redact(`AWS_ACCESS_KEY_ID=${AWS_KEY}`);
  assert.ok(!out.text.includes(AWS_KEY));
  assert.ok(out.text.includes('[REDACTED:aws-key]'));
  assert.equal(out.hits['aws-key'], 1);
});

test('Stripe, Slack and Google keys are redacted', () => {
  const stripe = redact(`pay.setKey("${STRIPE_KEY}");`);
  assert.ok(!stripe.text.includes(STRIPE_KEY));
  assert.equal(stripe.hits['stripe-key'], 1);

  const slack = 'xoxb-' + '123456789012-123456789012-' + 'abcdefghijklmnopqrstuvwx';
  const slackOut = redact(`slack: ${slack}`);
  assert.ok(!slackOut.text.includes(slack));
  assert.equal(slackOut.hits['slack-token'], 1);

  const google = 'AIza' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r'; // 39 chars: AIza + 35
  const googleOut = redact(`maps("${google}")`);
  assert.ok(!googleOut.text.includes(google));
  assert.equal(googleOut.hits['google-key'], 1);
});

test('private key blocks are redacted as a whole', () => {
  const key = [
    '-----BEGIN RSA PRIVATE KEY-----',
    'MIIEowIBAAKCAQEA1234567890abcdefghij',
    'abcdefghijklmnopqrstuvwxyz0123456789',
    '-----END RSA PRIVATE KEY-----',
  ].join('\n');
  const out = redact(`before\n${key}\nafter`);
  assert.ok(!out.text.includes('MIIEowIBAAKCAQEA'));
  assert.ok(out.text.includes('before'));
  assert.ok(out.text.includes('after'));
  assert.ok(out.text.includes('[REDACTED:private-key]'));
  assert.equal(out.hits['private-key'], 1);
});

test('JWTs and bearer tokens are redacted', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456';
  const out = redact(`Authorization: Bearer ${jwt}`);
  assert.ok(!out.text.includes(jwt));
  assert.ok(out.text.includes('[REDACTED:jwt]'));
  assert.equal(out.hits.jwt, 1);

  const bearer = redact('Authorization: Bearer 8f2kq9z1m4n7p0r3s6t9v2w5');
  assert.ok(!bearer.text.includes('8f2kq9z1m4n7p0r3s6t9v2w5'));
  assert.ok(bearer.text.includes('[REDACTED:bearer-token]'));
});

test('credentials in URLs are redacted', () => {
  const out = redact('const url = "postgres://user:supersecretpass@db.internal:5432/app";');
  assert.ok(!out.text.includes('supersecretpass'));
  assert.ok(out.text.includes('postgres://user:[REDACTED:url-credentials]@db.internal:5432/app'));
  assert.equal(out.hits['url-credentials'], 1);
});

test('secret assignments keep the key and redact the value', () => {
  const out = redact([
    'const apiKey = "' + STRIPE_KEY + '";',
    'const cfg = { password: "hunter2hunter2hunter2" };',
    'export SECRET_KEY="Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MA=="',
    'DB_PASSWORD=supersecretpassword',
  ].join('\n'));
  assert.ok(!out.text.includes(STRIPE_KEY.replace('sk_live_', 'sk_live_')) || out.text.includes('[REDACTED:stripe-key]'));
  assert.ok(!out.text.includes('hunter2hunter2hunter2'));
  assert.ok(!out.text.includes('Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MA=='));
  assert.ok(!out.text.includes('supersecretpassword'));
  assert.ok(out.text.includes('password: "[REDACTED:secret-assignment]"'));
  assert.ok(out.text.includes('DB_PASSWORD=[REDACTED:secret-assignment]'));
  assert.ok(out.hits['secret-assignment'] >= 3);
});

test('code that only mentions token names is not redacted', () => {
  const samples = [
    'const token = getToken();',
    'const token = req.headers.authorization;',
    'let password = "";',
    'apiKey = process.env.API_KEY;',
    'const secret = loadSecret(name);',
    'password: userInput,',
  ];
  for (const sample of samples) {
    const out = redact(sample);
    assert.equal(out.total, 0, `should not redact: ${sample} -> ${out.text}`);
    assert.equal(out.text, sample);
  }
});

test('placeholder values are left alone', () => {
  const samples = [
    'apiKey = "your_api_key_here_123"',
    'password = "changeme123456"',
    'token = "xxxxxxxxxxxxxxxxxxxx"',
    'secret = "example_secret_value_123"',
    'API_KEY=your_key_here',
  ];
  for (const sample of samples) {
    assert.equal(redact(sample).total, 0, `placeholder kept: ${sample}`);
  }
});

test('.env files redact every value and keep every key', () => {
  const out = redact('# comment\nAPI_KEY=abc123def456ghi789\nDB_PASSWORD=supersecretpassword\nEMPTY=\nQUOTED="hello"\nexport FLAG=true\n', { fileName: '.env' });
  assert.ok(!out.text.includes('abc123def456ghi789'));
  assert.ok(!out.text.includes('supersecretpassword'));
  assert.ok(out.text.includes('API_KEY=[REDACTED:env]'));
  assert.ok(out.text.includes('DB_PASSWORD=[REDACTED:env]'));
  assert.ok(out.text.includes('EMPTY='));
  assert.ok(out.text.includes('# comment'));
  assert.ok(out.text.includes('QUOTED=[REDACTED:env]'));
  assert.equal(out.hits.env, 4);
});

test('.env.example files are not treated as secret .env files', () => {
  const { isEnvFileName: isEnv } = require('../src/redact');
  assert.equal(isEnv('.env.example'), true); // raw name check: still an env-shaped name
  const out = redact('API_KEY=your_key_here\n', { fileName: '.env.example' });
  // Placeholder value stays intact because only real .env files use the blanket env rule.
  assert.equal(out.text, 'API_KEY=your_key_here\n');
  assert.equal(out.total, 0);
});

test('looksLikeSecret and isEnvFileName helpers', () => {
  assert.equal(looksLikeSecret('hunter2hunter2hunter2', true), true);
  assert.equal(looksLikeSecret('getToken', false), false);
  assert.equal(looksLikeSecret('req.headers.authorization', false), false);
  assert.equal(looksLikeSecret('your_key_here_123', true), false);
  assert.equal(isEnvFileName('.env'), true);
  assert.equal(isEnvFileName('config/.env.local'), true);
  assert.equal(isEnvFileName('src/env.js'), false);
});

test('counts aggregate across multiple rules and occurrences', () => {
  const text = [
    GITHUB_TOKEN,
    GITHUB_TOKEN,
    AWS_KEY,
    'password = "hunter2hunter2hunter2"',
  ].join('\n');
  const out = redact(text);
  assert.equal(out.hits['github-token'], 2);
  assert.equal(out.hits['aws-key'], 1);
  assert.equal(out.hits['secret-assignment'], 1);
  assert.equal(out.total, 4);
  assert.ok(!out.text.includes(GITHUB_TOKEN));
  assert.ok(!out.text.includes(AWS_KEY));
});

test('redactEnv redacts values directly', () => {
  const out = redactEnv('A=1\nB=hello world\n# c\n');
  assert.equal(out, 'A=[REDACTED:env]\nB=[REDACTED:env]\n# c\n');
});

test('empty input is safe', () => {
  const out = redact('');
  assert.equal(out.text, '');
  assert.equal(out.total, 0);
  assert.deepEqual(out.hits, {});
  assert.equal(redact(null).text, '');
});
