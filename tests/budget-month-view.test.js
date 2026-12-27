'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/budget-month-view.js');
const { budgetMonthView } = window.AureonBudgetMonthView;
const round = n => Math.round(n * 100) / 100;
const make = overrides => ({
  monthKey: '2026-12',
  currentMonthKey: '2026-12',
  monthTransactions: [],
  virtualTransactions: [],
  categories: ['Casa', 'Alimentação', 'Transporte'],
  budgets: { Casa: 100, Alimentação: 500 },
  spentForCategory: category => ({ real: 0, virtual: 0, total: 0 }),
  carryForCategory: () => 0,
  rolloverEnabled: () => false,
  round,
  ...overrides
});

test('monta linhas para categorias orçadas ou com gasto', () => {
  const view = budgetMonthView(make({
    spentForCategory: category => category === 'Transporte'
      ? { real: 25, virtual: 0, total: 25 }
      : { real: 0, virtual: 0, total: 0 }
  }));
  assert.deepEqual(view.rows.map(row => row.category), ['Casa', 'Alimentação', 'Transporte']);
  assert.equal(view.rows[2].base, 0);
  assert.equal(view.totalBase, 600);
});

test('inclui pendentes reais de receitas e despesas', () => {
  const view = budgetMonthView(make({
    monthTransactions: [
      { type: 'expense', status: 'pending', amount: 40 },
      { type: 'expense', status: 'paid', amount: 90 },
      { type: 'income', status: 'pending', amount: 200 }
    ]
  }));
  assert.equal(view.payableReal, 40);
  assert.equal(view.receivableReal, 200);
  assert.equal(view.payable, 40);
  assert.equal(view.receivable, 200);
});

test('soma recorrências virtuais somente em mês futuro', () => {
  const virtual = [
    { type: 'expense', amount: 30 },
    { type: 'income', amount: 700 }
  ];
  const future = budgetMonthView(make({ monthKey: '2027-01', virtualTransactions: virtual }));
  assert.equal(future.isFuture, true);
  assert.equal(future.payableVirtual, 30);
  assert.equal(future.receivableVirtual, 700);
  const current = budgetMonthView(make({ virtualTransactions: virtual }));
  assert.equal(current.payableVirtual, 0);
  assert.equal(current.virtual.length, 0);
});

test('calcula limite, percentual e alerta com rollover', () => {
  const view = budgetMonthView(make({
    spentForCategory: () => ({ real: 96, virtual: 0, total: 96 }),
    carryForCategory: () => 20,
    rolloverEnabled: () => true
  }));
  const row = view.rows[0];
  assert.equal(row.limit, 120);
  assert.equal(row.pct, 96 / 120 * 100);
  assert.equal(row.alert, 'warn');
  assert.equal(row.rollover, true);
  assert.equal(row.carry, 20);
});

test('marca categoria acima do limite', () => {
  const view = budgetMonthView(make({
    spentForCategory: () => ({ real: 150, virtual: 0, total: 150 })
  }));
  assert.equal(view.rows[0].alert, 'over');
});

test('totais agregam apenas categorias com orçamento base', () => {
  const view = budgetMonthView(make({
    categories: ['Casa', 'Transporte'],
    budgets: { Casa: 100, Transporte: 0 },
    spentForCategory: category => category === 'Casa'
      ? { real: 30, virtual: 10, total: 40 }
      : { real: 500, virtual: 0, total: 500 },
    carryForCategory: () => 25
  }));
  assert.equal(view.rows.length, 2);
  assert.equal(view.totalLimit, 125);
  assert.equal(view.totalSpent, 40);
  assert.equal(view.totalSpentVirtual, 10);
});

test('arredonda agregados monetários', () => {
  const view = budgetMonthView(make({
    monthTransactions: [
      { type: 'expense', status: 'pending', amount: 10.105 },
      { type: 'expense', status: 'pending', amount: 20.105 }
    ]
  }));
  // Preserva a regra original: soma os valores e arredonda o agregado uma única vez.
  // Lançamentos válidos do app já são registrados em centavos.
  assert.equal(view.payableReal, 30.21);
  assert.equal(view.payable, 30.21);
});

test('exige callbacks de dependência', () => {
  assert.throws(() => budgetMonthView({}), /Dependências da visão mensal/);
});
