'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/category-rules.js');
const { byCategory } = window.AureonCategoryRules;

test('agrupa despesas por categoria e arredonda centavos', () => {
  const rows = byCategory([
    { type: 'expense', category: 'Alimentação', amount: 10.105 },
    { type: 'expense', category: 'Alimentação', amount: 5.2 },
    { type: 'expense', category: 'Transporte', amount: 20 }
  ]);
  assert.deepEqual(rows, [['Transporte', 20], ['Alimentação', 15.31]]);
});

test('ignora lançamentos pendentes e tipos diferentes', () => {
  const rows = byCategory([
    { type: 'expense', category: 'Casa', amount: 30 },
    { type: 'expense', category: 'Casa', amount: 50, status: 'pending' },
    { type: 'income', category: 'Salário', amount: 100 }
  ]);
  assert.deepEqual(rows, [['Casa', 30]]);
});

test('usa Outros quando a categoria está ausente ou vazia', () => {
  const rows = byCategory([
    { type: 'expense', amount: 12 },
    { type: 'expense', category: '', amount: 8 }
  ]);
  assert.deepEqual(rows, [['Outros', 20]]);
});

test('permite agregar receitas explicitamente', () => {
  const rows = byCategory([
    { type: 'income', category: 'Salário', amount: 2500 },
    { type: 'expense', category: 'Casa', amount: 500 }
  ], 'income');
  assert.deepEqual(rows, [['Salário', 2500]]);
});

test('retorna lista vazia sem lançamentos do tipo solicitado', () => {
  assert.deepEqual(byCategory([], 'expense'), []);
  assert.deepEqual(byCategory([{ type: 'income', amount: 1 }], 'expense'), []);
});
