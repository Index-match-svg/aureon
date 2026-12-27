'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/goal-rules.js');
const { goalProgress, goalDeadlinePlan } = window.AureonGoalRules;
const context = {
  todayKey: '2026-12-26',
  currentMonth: '2026-12',
  diffMonths: (from, to) => {
    const [fy, fm] = from.split('-').map(Number);
    const [ty, tm] = to.split('-').map(Number);
    return (ty - fy) * 12 + tm - fm;
  }
};

test('calcula progresso normal da meta', () => {
  assert.deepEqual(goalProgress({ target: 1000, saved: 250 }), { target: 1000, saved: 250, percent: 25 });
});

test('limita o progresso a 100% e não permite alvo menor que um centavo', () => {
  assert.deepEqual(goalProgress({ target: 0, saved: 50 }), { target: 0.01, saved: 50, percent: 100 });
});

test('normaliza valor guardado negativo para zero', () => {
  assert.deepEqual(goalProgress({ target: 200, saved: -10 }), { target: 200, saved: 0, percent: 0 });
});

test('meta concluída não apresenta plano de prazo', () => {
  assert.deepEqual(goalDeadlinePlan({ target: 100, saved: 100, deadline: '2027-03-10' }, context),
    { status: 'completed', left: 0, deadlineBR: '', months: 0, monthlyAmount: 0 });
});

test('meta sem prazo não apresenta plano mensal', () => {
  assert.equal(goalDeadlinePlan({ target: 100, saved: 25 }, context).status, 'none');
});

test('prazo vencido retorna o saldo restante e a data formatada', () => {
  assert.deepEqual(goalDeadlinePlan({ target: 500, saved: 200, deadline: '2026-12-25' }, context),
    { status: 'overdue', left: 300, deadlineBR: '25/12/2026', months: 0, monthlyAmount: 0 });
});

test('prazo no mês atual usa um mês inclusivo', () => {
  const plan = goalDeadlinePlan({ target: 500, saved: 200, deadline: '2026-12-31' }, context);
  assert.equal(plan.status, 'active');
  assert.equal(plan.months, 1);
  assert.equal(plan.monthlyAmount, 300);
});

test('prazo futuro conta os meses de forma inclusiva', () => {
  const plan = goalDeadlinePlan({ target: 1200, saved: 200, deadline: '2027-02-28' }, context);
  assert.equal(plan.months, 3);
  assert.equal(plan.monthlyAmount, 1000 / 3);
});

test('valores ausentes ou inválidos mantêm conversão original para zero', () => {
  assert.deepEqual(goalProgress({ target: 'x', saved: 'y' }), { target: 0.01, saved: 0, percent: 0 });
  assert.equal(goalDeadlinePlan({ target: 'x', saved: 'y' }, context).status, 'completed');
});
