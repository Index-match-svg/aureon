'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/budget-rules.js');
const { calculateCarry } = window.AureonBudgetRules;

test('acumula sobra mensal sem ultrapassar o orçamento base', () => {
  assert.equal(calculateCarry(100, [20, 30]), 100);
});

test('zera o carry quando há estouro e não carrega dívida', () => {
  assert.equal(calculateCarry(100, [130, 25]), 75);
});

test('limita a sobra ao teto de um orçamento base', () => {
  assert.equal(calculateCarry(100, [-50]), 100);
});

test('trata orçamento ausente e lista inválida como zero', () => {
  assert.equal(calculateCarry(0, [10]), 0);
  assert.equal(calculateCarry(100, null), 0);
});

test('arredonda valores monetários em centavos', () => {
  assert.equal(calculateCarry(100, [33.335]), 66.67);
});
