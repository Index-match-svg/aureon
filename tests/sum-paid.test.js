'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/sum-paid.js');
const { sumPaid } = window.AureonSumPaid;

test('soma somente lançamentos do tipo solicitado', () => {
  assert.equal(sumPaid([
    { type: 'income', amount: 100 },
    { type: 'expense', amount: 25 }
  ], 'income'), 100);
});

test('ignora lançamentos pendentes', () => {
  assert.equal(sumPaid([
    { type: 'expense', amount: 30, status: 'paid' },
    { type: 'expense', amount: 20, status: 'pending' }
  ], 'expense'), 30);
});

test('trata valores ausentes ou inválidos como zero', () => {
  assert.equal(sumPaid([
    { type: 'expense', amount: '12.50' },
    { type: 'expense', amount: null },
    { type: 'expense', amount: 'inválido' }
  ], 'expense'), 12.5);
});

test('arredonda o total para centavos', () => {
  assert.equal(sumPaid([
    { type: 'expense', amount: 10.1 },
    { type: 'expense', amount: 0.2 }
  ], 'expense'), 10.3);
});

test('lista vazia retorna zero', () => {
  assert.equal(sumPaid([], 'income'), 0);
});
