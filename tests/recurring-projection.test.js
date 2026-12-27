// Testes puros da projeção de recorrências.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, Date, Math, Number, String, Object, Array, RegExp };
for (const file of [
  'js/core/utils.js',
  'js/finance/recurring-rules.js',
  'js/finance/recurring-projection.js'
]) {
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
}
const U = context.window.AureonCoreUtils;
const R = context.window.AureonRecurringRules;
const P = context.window.AureonRecurringProjection;
const round = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const deps = {
  isValidMonth: U.isValidMonth,
  isScheduledForMonth: R.isScheduledForMonth,
  hasOccurrence: R.hasOccurrence,
  recurringDate: R.recurringDate,
  round
};

test('gera recorrência virtual com data, valor e categoria padrão', () => {
  const rules = [{
    id: 'r1', type: 'expense', amount: 25.555, description: 'Aluguel',
    account: 'Conta', day: 31, startMonth: '2026-01', active: true
  }];
  const result = P.virtualRecurringForMonth(rules, [], '2026-02', deps);
  assert.equal(result.length, 1);
  assert.deepEqual({ ...result[0] }, {
    recId: 'r1', type: 'expense', amount: 25.56, description: 'Aluguel',
    category: 'Outros', account: 'Conta', day: 28,
    date: '2026-02-28', virtual: true
  });
});

test('não gera recorrência já marcada como gerada no próprio cadastro', () => {
  const rules = [{
    id: 'r1', type: 'expense', amount: 10, day: 5,
    startMonth: '2026-01', generated: ['2026-03']
  }];
  assert.deepEqual(P.virtualRecurringForMonth(rules, [], '2026-03', deps), []);
});

test('não duplica recorrência com lançamento real associado', () => {
  const rules = [{
    id: 'r1', type: 'income', amount: 100, day: 5, startMonth: '2026-01'
  }];
  const tx = [{ id: 'tx1', recurringKey: 'r1|2026-03', type: 'income' }];
  assert.deepEqual(P.virtualRecurringForMonth(rules, tx, '2026-03', deps), []);
});

test('respeita recorrência pausada e limites de início e fim', () => {
  const rules = [
    { id: 'paused', type: 'expense', day: 1, startMonth: '2026-01', active: false },
    { id: 'early', type: 'expense', day: 1, startMonth: '2026-04' },
    { id: 'ended', type: 'expense', day: 1, startMonth: '2026-01', endMonth: '2026-02' }
  ];
  assert.deepEqual(P.virtualRecurringForMonth(rules, [], '2026-03', deps), []);
});

test('mês inválido não gera ocorrências', () => {
  assert.equal(P.virtualRecurringForMonth([
    { id: 'r1', type: 'expense', day: 1, startMonth: '2026-01' }
  ], [], '2026-13', deps).length, 0);
});

test('ordena ocorrências por dia e depois pela descrição', () => {
  const rules = [
    { id: 'b', type: 'expense', amount: 1, description: 'Zebra', day: 10, startMonth: '2026-01' },
    { id: 'c', type: 'expense', amount: 1, description: 'Mercado', day: 5, startMonth: '2026-01' },
    { id: 'a', type: 'expense', amount: 1, description: 'Água', day: 5, startMonth: '2026-01' }
  ];
  const result = P.virtualRecurringForMonth(rules, [], '2026-03', deps);
  assert.deepEqual(result.map(x => x.recId), ['a', 'c', 'b']);
});

test('soma lançamentos gerados e virtuais por direção sem incluir transferências', () => {
  const tx = [
    { recurringKey: 'r1|2026-03', type: 'income', amount: 100.10 },
    { recurringKey: 'r2|2026-03', type: 'expense', amount: 25.25 },
    { recurringKey: 'r3|2026-03', type: 'transfer', amount: 900 },
    { recurringKey: 'r4|2026-02', type: 'income', amount: 700 }
  ];
  const virtual = [
    { type: 'income', amount: 50.20 },
    { type: 'expense', amount: 10.10 },
    { type: 'transfer', amount: 500 }
  ];
  const result = P.recurringTotalsForMonth(tx, virtual, '2026-03', round);
  assert.equal(result.generated.length, 2);
  assert.equal(result.generatedIncome, 100.10);
  assert.equal(result.generatedExpense, 25.25);
  assert.equal(result.virtualIncome, 50.20);
  assert.equal(result.virtualExpense, 10.10);
  assert.equal(result.income, 150.30);
  assert.equal(result.expense, 35.35);
  assert.equal(result.virtual, virtual);
});

test('totais aceitam coleções ausentes sem criar valores', () => {
  const result = P.recurringTotalsForMonth(null, null, '2026-03', round);
  assert.equal(result.generated.length, 0);
  assert.equal(result.virtual.length, 0);
  assert.equal(result.income, 0);
  assert.equal(result.expense, 0);
});

test('exige dependências explícitas para evitar estado global oculto', () => {
  assert.throws(() => P.virtualRecurringForMonth([], [], '2026-03'), err => err && err.name === 'TypeError');
  assert.throws(() => P.recurringTotalsForMonth([], [], '2026-03'), err => err && err.name === 'TypeError');
});
