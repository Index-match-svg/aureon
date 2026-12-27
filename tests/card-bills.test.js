'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/card-bills.js');
const { cardBill, cardCharges } = window.AureonCardBills;

function addMonths(key, offset) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function formatMonthKey(date) { return String(date).slice(0, 7); }
function installmentAmount(p, i) {
  const n = Math.max(1, Number(p.installments) || 1);
  const total = Math.round((Number(p.amount) || 0) * 100);
  const base = Math.floor(total / n);
  return (i === n - 1 ? total - base * (n - 1) : base) / 100;
}
const dependencies = { formatMonthKey, addMonths, installmentAmount };
const purchase = (overrides = {}) => ({
  id: 'p1', cardId: 'c1', date: '2026-01-31', amount: 100,
  installments: 3, description: 'Compra', category: 'Casa', ...overrides
});
const installmentForMonth = (p, month) => {
  const start = p.month || formatMonthKey(p.date);
  const [y1, m1] = start.split('-').map(Number);
  const [y2, m2] = month.split('-').map(Number);
  const index = (y2 - y1) * 12 + m2 - m1;
  const count = Math.max(1, Number(p.installments) || 1);
  return index >= 0 && index < count ? installmentAmount(p, index) : 0;
};

test('fatura soma apenas parcelas do cartão e mês solicitados', () => {
  const rows = [purchase(), purchase({ id: 'p2', amount: 60, installments: 2 }),
    purchase({ id: 'p3', cardId: 'c2', amount: 90 })];
  assert.equal(cardBill(rows, 'c1', '2026-01', installmentForMonth), 63.33);
  assert.equal(cardBill(rows, 'c1', '2026-02', installmentForMonth), 63.33);
  assert.equal(cardBill(rows, 'c2', '2026-01', installmentForMonth), 30);
});

test('fatura de mês sem parcelas retorna zero', () => {
  assert.equal(cardBill([purchase()], 'c1', '2026-05', installmentForMonth), 0);
});

test('fatura arredonda e soma em centavos inteiros', () => {
  const rows = [purchase({ amount: 10.01, installments: 3 }),
    purchase({ id: 'p2', amount: 10.01, installments: 3 })];
  assert.equal(cardBill(rows, 'c1', '2026-01', installmentForMonth), 6.66);
});

test('cardCharges gera todas as parcelas com valores e identificadores estáveis', () => {
  const rows = cardCharges([purchase()], [{ id: 'c1', name: 'Principal' }], dependencies);
  assert.deepEqual(rows.map(x => [x.id, x.amount, x.date]), [
    ['p1#0', 33.33, '2026-01-31'],
    ['p1#1', 33.33, '2026-02-28'],
    ['p1#2', 33.34, '2026-03-31']
  ]);
});

test('cardCharges preserva categoria, descrição e nome do cartão', () => {
  const [row] = cardCharges([purchase({ installments: 1 })],
    [{ id: 'c1', name: 'Cartão Premium' }], dependencies);
  assert.equal(row.description, 'Compra (1/1)');
  assert.equal(row.category, 'Casa');
  assert.equal(row.account, 'Cartão Premium');
  assert.equal(row.status, 'paid');
  assert.equal(row.cardCharge, true);
  assert.equal(row.type, 'expense');
});

test('cardCharges usa defaults para categoria e cartão ausente', () => {
  const [row] = cardCharges([purchase({ category: '', cardId: 'missing', installments: 1 })], [], dependencies);
  assert.equal(row.category, 'Compras');
  assert.equal(row.account, 'Cartão');
});

test('cardCharges respeita mês inicial explícito e datas curtas de fevereiro', () => {
  const [row] = cardCharges([purchase({ month: '2026-02', installments: 1 })], [], dependencies);
  assert.equal(row.date, '2026-02-28');
});

test('entradas vazias são aceitas e dependências ausentes são rejeitadas', () => {
  assert.deepEqual(cardCharges(null, null, dependencies), []);
  assert.equal(cardBill(null, 'c1', '2026-01', installmentForMonth), 0);
  assert.throws(() => cardCharges([], [], {}), /Dependências/);
});

test('cardBill soma parcelas mesmo quando o cadastro do cartão foi removido', () => {
  const rows = [
    purchase({ id: 'orphan-1', cardId: 'deleted-card', amount: 100, installments: 1 }),
    purchase({ id: 'orphan-2', cardId: 'deleted-card', amount: 100, installments: 1 })
  ];
  assert.equal(cardBill(rows, 'deleted-card', '2026-01', installmentForMonth), 200);
});
