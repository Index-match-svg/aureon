// Testes puros dos gastos mensais e rollover de orçamento.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../js/finance/budget-rules.js');
require('../js/finance/budget-spending.js');
const { calculateCarry } = window.AureonBudgetRules;
const { budgetSpentForMonth, budgetCarryForMonth } = window.AureonBudgetSpending;
const { addMonths, diffMonths, isValidMonth } = (() => {
  delete require.cache[require.resolve('../js/core/utils.js')];
  require('../js/core/utils.js');
  return window.AureonCoreUtils;
})();
const round = n => Math.round(n * 100) / 100;
const carryDeps = spentForMonth => ({
  isValidMonth, addMonths, diffMonths, spentForMonth, calculateCarry
});

test('gasto real inclui lançamentos pagos e pendentes da categoria', () => {
  const tx = [
    { type: 'expense', category: 'Casa', amount: 80, status: 'paid' },
    { type: 'expense', category: 'Casa', amount: 20, status: 'pending' },
    { type: 'income', category: 'Casa', amount: 500 },
    { type: 'expense', category: 'Transporte', amount: 30 }
  ];
  assert.deepEqual(budgetSpentForMonth(tx, [], '2026-12', '2026-12', 'Casa', round),
    { real: 100, virtual: 0, total: 100 });
});

test('gasto real usa Outros quando a categoria está ausente', () => {
  assert.deepEqual(budgetSpentForMonth([
    { type: 'expense', amount: 12.345 },
    { type: 'expense', category: '', amount: 7.655 }
  ], [], '2026-12', '2026-12', 'Outros', round),
  { real: 20, virtual: 0, total: 20 });
});

test('gastos virtuais entram somente em meses futuros', () => {
  const virtual = [
    { type: 'expense', category: 'Casa', amount: 40 },
    { type: 'income', category: 'Casa', amount: 900 },
    { type: 'expense', category: 'Transporte', amount: 10 }
  ];
  assert.deepEqual(budgetSpentForMonth([], virtual, '2027-01', '2026-12', 'Casa', round),
    { real: 0, virtual: 40, total: 40 });
  assert.deepEqual(budgetSpentForMonth([], virtual, '2026-12', '2026-12', 'Casa', round),
    { real: 0, virtual: 0, total: 0 });
  assert.deepEqual(budgetSpentForMonth([], virtual, '2026-11', '2026-12', 'Casa', round),
    { real: 0, virtual: 0, total: 0 });
});

test('arredonda valores reais, virtuais e total em centavos', () => {
  assert.deepEqual(budgetSpentForMonth([
    { type: 'expense', category: 'Casa', amount: 10.105 }
  ], [
    { type: 'expense', category: 'Casa', amount: 20.105 }
  ], '2027-01', '2026-12', 'Casa', round),
  { real: 10.11, virtual: 20.11, total: 30.22 });
});

test('rollover desligado ou orçamento base zero não gera sobra', () => {
  const spent = () => ({ total: 0 });
  assert.equal(budgetCarryForMonth('2027-01', 'Casa', { Casa: 100 }, null, carryDeps(spent)), 0);
  assert.equal(budgetCarryForMonth('2027-01', 'Casa', { Casa: 0 }, { Casa: { since: '2026-01' } }, carryDeps(spent)), 0);
});

test('não aplica rollover no mês em que foi ligado ou antes dele', () => {
  const spent = () => ({ total: 0 });
  const deps = carryDeps(spent);
  const budgets = { Casa: 100 };
  const rollover = { Casa: { since: '2026-12' } };
  assert.equal(budgetCarryForMonth('2026-12', 'Casa', budgets, rollover, deps), 0);
  assert.equal(budgetCarryForMonth('2026-11', 'Casa', budgets, rollover, deps), 0);
});

test('acumula sobras dos meses anteriores respeitando o teto do orçamento base', () => {
  const spent = () => ({ total: 20 });
  assert.equal(budgetCarryForMonth('2027-03', 'Casa', { Casa: 100 },
    { Casa: { since: '2027-01' } }, carryDeps(spent)), 100);
});

test('estouro de orçamento zera sobra e não vira dívida', () => {
  const monthly = { '2027-01': 130, '2027-02': 25 };
  const spent = key => ({ total: monthly[key] || 0 });
  assert.equal(budgetCarryForMonth('2027-03', 'Casa', { Casa: 100 },
    { Casa: { since: '2027-01' } }, carryDeps(spent)), 75);
});

test('mês since inválido mantém o fallback original para o mês consultado', () => {
  const spent = () => ({ total: 0 });
  assert.equal(budgetCarryForMonth('2027-01', 'Casa', { Casa: 100 },
    { Casa: { since: 'invalido' } }, carryDeps(spent)), 0);
});

test('mantém a trava de segurança do histórico em 60 meses', () => {
  let calls = 0;
  const spent = () => { calls++; return { total: 0 }; };
  budgetCarryForMonth('2032-01', 'Casa', { Casa: 100 },
    { Casa: { since: '2026-01' } }, carryDeps(spent));
  assert.equal(calls, 62);
});
