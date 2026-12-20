import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { hasCostaRicanIdNumberFormat } = require('../dist/index.js');

test('accepts eight ASCII digits, including leading zeroes', () => {
  assert.equal(hasCostaRicanIdNumberFormat('01234567'), true);
});

test('rejects invalid IDs without trimming or removing separators', () => {
  for (const value of ['', '1234567', '123456789', ' 12345678 ', '12345678\n', '1234-5678', '１２３４５６７８']) {
    assert.equal(hasCostaRicanIdNumberFormat(value), false, JSON.stringify(value));
  }
});
