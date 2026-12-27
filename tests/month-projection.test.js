'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/month-projection.js');
const { monthProjection } = window.AureonMonthProjection;
const round = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const monthDiff = (from, to) => {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + tm - fm;
};
const make = overrides => ({
  monthKey: '2027-01',
  currentMonthKey: '2026-12',
  isValidMonth: value => /^\\d{4}-(0[1-9]|1[0-2])$/.test(value),
  diffMonths: monthDiff,
  recurringTotalsForMonth: () => ({
    generated: [],
    virtual: [],
    income: 1000,
    expense: 300
  }),
  projectCashflow: () => ({ projections: [] }),
  cards: [],
  addMonths: (key, amount) => {
    const [year, month] = key.split('-').map(Number);
    const date = new Date(year, month - 1 + amount, 1);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
  },
  dueDate: (_card, billKey) => billKey + '-10',
  cardInvoiceState: () => ({ open: 0 }),
  round,
  ...overrides
});

test('mês atual, passado ou inválido não gera visão projetada', () => {
  assert.equal(monthProjection(make({ monthKey: '2026-12' })), null);
  assert.equal(monthProjection(make({ monthKey: '2026-11' })), null);
  assert.equal(monthProjection(make({ monthKey: '2027-13' })), null);
});

test('compõe lançamentos gerados e virtuais em ordem por dia e descrição', () => {
  const totals = {
    generated: [
      { recurringKey: 'g1|2027-01', type: 'expense', amount: 25.555,
        description: 'Zebra', date: '2027-01-05', status: 'pending', account: 'Conta' },
      { recurringKey: 'g2|2027-01', type: 'income', amount: 100,
        description: 'Água', date: '2027-01-05', status: 'pending' }
    ],
    virtual: [
      { recId: 'v1', type: 'expense', amount: 10, description: 'Mercado',
        category: 'Casa', day: 3, date: '2027-01-03', virtual: true }
    ],
    income: 100,
    expense: 35.56
  };
  const view = monthProjection(make({ recurringTotalsForMonth: () => totals }));
  assert.deepEqual(view.items.map(item => item.description), ['Mercado', 'Água', 'Zebra']);
  assert.equal(view.items[1].recId, 'g2');
  assert.equal(view.items[2].amount, 25.56);
  assert.equal(view.items[2].category, 'Outros');
  assert.equal(view.items[2].virtual, false);
  assert.equal(view.totals, totals);
});

test('usa a entrada do fluxo de caixa quando o mês está no horizonte', () => {
  let receivedHorizon = null;
  const view = monthProjection(make({
    projectCashflow: horizon => {
      receivedHorizon = horizon;
      return { projections: [{
        month: '2027-01', cardDue: 200, otherFlow: -50,
        recIncome: 1200, recExpense: 400,
        projectedBalance: 850, prevBalance: 300
      }] };
    }
  }));
  assert.equal(receivedHorizon, 2);
  assert.equal(view.cardDue, 200);
  assert.equal(view.otherFlow, -50);
  assert.equal(view.recIncome, 1200);
  assert.equal(view.recExpense, 400);
  assert.equal(view.result, 550);
  assert.equal(view.endBalance, 850);
  assert.equal(view.prevBalance, 300);
  assert.equal(view.beyondHorizon, false);
});

test('além do horizonte usa totais recorrentes e calcula faturas pelo vencimento', () => {
  let called = false;
  const view = monthProjection(make({
    monthKey: '2028-01',
    cards: [
      { id: 'a', due: 10, close: 20 },
      { id: 'b', due: 25, close: 20 },
      { id: 'c', due: 10, close: 20 }
    ],
    dueDate: (_card, billKey) => billKey === '2027-12' ? '2028-01-10' : billKey + '-25',
    cardInvoiceState: (_card, billKey) => ({ open: billKey === '2027-12' ? 75 : 40 }),
    projectCashflow: () => { called = true; return { projections: [] }; }
  }));
  assert.equal(called, false);
  assert.equal(view.cardDue, 190);
  assert.equal(view.recIncome, 1000);
  assert.equal(view.recExpense, 300);
  assert.equal(view.result, 510);
  assert.equal(view.endBalance, null);
  assert.equal(view.prevBalance, null);
  assert.equal(view.beyondHorizon, true);
});

test('se não houver entrada para o mês no horizonte usa totais e fallback de faturas', () => {
  const view = monthProjection(make({
    cards: [{ id: 'a', due: 10, close: 20 }],
    dueDate: () => '2027-01-10',
    cardInvoiceState: () => ({ open: 125 })
  }));
  assert.equal(view.cardDue, 125);
  assert.equal(view.otherFlow, 0);
  assert.equal(view.recIncome, 1000);
  assert.equal(view.recExpense, 300);
  assert.equal(view.result, 575);
  assert.equal(view.endBalance, null);
});

test('não altera os arrays recebidos na composição', () => {
  const generated = [{ recurringKey: 'x|2027-01', type: 'income', amount: 1,
    description: 'Gerada', date: '2027-01-01' }];
  const virtual = [{ type: 'expense', amount: 2, description: 'Virtual',
    day: 2, virtual: true }];
  const beforeGenerated = generated.slice();
  const beforeVirtual = virtual.slice();
  monthProjection(make({ recurringTotalsForMonth: () => ({
    generated, virtual, income: 1, expense: 2
  }) }));
  assert.deepEqual(generated, beforeGenerated);
  assert.deepEqual(virtual, beforeVirtual);
});

test('exige dependências explícitas para evitar estado global oculto', () => {
  assert.throws(() => monthProjection(), err => err && err.name === 'TypeError');
  assert.throws(() => monthProjection(make({ round: null })), err => err && err.name === 'TypeError');
});
