'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
global.window.AureonCoreUtils = {
  isValidMonth: key => /^\\d{4}-(0[1-9]|1[0-2])$/.test(String(key)),
  formatMonthKey: date => String(date || '').slice(0, 7),
  addMonths: (key, delta) => {
    const [year, month] = key.split('-').map(Number);
    const date = new Date(year, month - 1 + delta, 1);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
  }
};
require('../js/finance/purchase-rules.js');
const { purchaseMonths, purchaseHasPaidInvoice } = window.AureonPurchaseRules;

test('gera os meses de todas as parcelas a partir do mês informado', () => {
  assert.deepEqual(purchaseMonths({ month: '2026-01', installments: 3 }), ['2026-01', '2026-02', '2026-03']);
});

test('usa a data da compra quando o mês não foi informado', () => {
  assert.deepEqual(purchaseMonths({ date: '2026-11-18', installments: 2 }), ['2026-11', '2026-12']);
});

test('trata quantidade ausente ou inválida como uma parcela', () => {
  assert.deepEqual(purchaseMonths({ month: '2026-04', installments: 0 }), ['2026-04']);
  assert.deepEqual(purchaseMonths({ month: '2026-04', installments: 'inválido' }), ['2026-04']);
});

test('identifica fatura paga do mesmo cartão dentro dos meses da compra', () => {
  const purchase = { cardId: 'card-1', month: '2026-01', installments: 2 };
  const tx = [{ type: 'transfer', toCard: 'card-1', status: 'paid', cardMonth: '2026-02' }];
  assert.equal(purchaseHasPaidInvoice(purchase, tx), true);
});

test('ignora pagamentos pendentes, outros cartões e meses fora da compra', () => {
  const purchase = { cardId: 'card-1', month: '2026-01', installments: 2 };
  const tx = [
    { type: 'transfer', toCard: 'card-1', status: 'pending', cardMonth: '2026-01' },
    { type: 'transfer', toCard: 'card-2', status: 'paid', cardMonth: '2026-02' },
    { type: 'transfer', toCard: 'card-1', status: 'paid', cardMonth: '2026-03' },
    { type: 'income', toCard: 'card-1', status: 'paid', cardMonth: '2026-01' }
  ];
  assert.equal(purchaseHasPaidInvoice(purchase, tx), false);
});

test('aceita lista de transações ausente sem lançar erro', () => {
  assert.equal(purchaseHasPaidInvoice({ cardId: 'card-1', month: '2026-01', installments: 1 }, null), false);
});
