'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/finance/period-compare.js');
const { compare } = globalThis.AureonPeriodCompare;
test('variações', () => {
  assert.deepEqual(compare(150, 100), { current: 150, previous: 100, diff: 50, pct: 50 });
  assert.equal(compare(50, 100).pct, -50);
  assert.equal(compare(100, 100).pct, 0);
  assert.equal(compare(100, 0).pct, null);
  assert.equal(compare(0, 0).pct, 0);
  assert.equal(compare(-50, -100).pct, 50);
  assert.equal(compare(-150, -100).pct, -50);
});
