'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { estimateTokens, formatTokens, parseBudget } = require('../src/tokens');

test('estimateTokens handles empty and blank input', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens(null), 0);
  assert.equal(estimateTokens('   \n\t '), 0);
});

test('estimateTokens counts words and punctuation deterministically', () => {
  assert.equal(estimateTokens('hello world'), 4); // ceil(5/4) + ceil(5/4)
  assert.equal(estimateTokens('a b'), 2);
  assert.equal(estimateTokens('{'), 1);
  assert.equal(estimateTokens('{"a": 1}'), 1 + 1 + 1 + 1 + 1 + 1 + 1); // { " a " : 1 }
  assert.equal(estimateTokens('hello world'), estimateTokens('hello world'));
});

test('estimateTokens grows monotonically with text length', () => {
  const short = estimateTokens('const x = 1;');
  const long = estimateTokens('const x = 1;\n'.repeat(50));
  assert.ok(long > short * 10);
});

test('estimateTokens returns an integer', () => {
  assert.ok(Number.isInteger(estimateTokens('some random source code with_symbols(1, 2, 3);')));
});

test('formatTokens uses compact units', () => {
  assert.equal(formatTokens(0), '0');
  assert.equal(formatTokens(950), '950');
  assert.equal(formatTokens(10000), '10k');
  assert.equal(formatTokens(12500), '12.5k');
  assert.equal(formatTokens(100000), '100k');
  assert.equal(formatTokens(1200000), '1.2M');
});

test('parseBudget accepts numbers and k/m suffixes', () => {
  assert.equal(parseBudget('32k'), 32000);
  assert.equal(parseBudget('32K'), 32000);
  assert.equal(parseBudget('1.5M'), 1500000);
  assert.equal(parseBudget('64000'), 64000);
  assert.equal(parseBudget('1.5k'), 1500);
  assert.equal(parseBudget(8000), 8000);
});

test('parseBudget treats 0 and off words as unlimited', () => {
  assert.equal(parseBudget('0'), 0);
  assert.equal(parseBudget('none'), 0);
  assert.equal(parseBudget('unlimited'), 0);
  assert.equal(parseBudget(0), 0);
});

test('parseBudget rejects garbage', () => {
  assert.equal(parseBudget('abc'), null);
  assert.equal(parseBudget('-5k'), null);
  assert.equal(parseBudget(''), null);
  assert.equal(parseBudget(null), null);
  assert.equal(parseBudget(-1), null);
  assert.equal(parseBudget(Infinity), null);
});
