'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../js/core/utils.js');
require('../js/finance/card-dates.js');
require('../js/finance/card-bills.js');
require('../js/finance/net-worth-rules.js');
const { addMonths, formatMonthKey } = window.AureonCoreUtils;
const { instAmount, purchaseInstallmentForMonth } = window.AureonCardDates;
const { cardBill } = window.AureonCardBills;
const { cardDebtAtMonth } = window.AureonNetWorthRules;

const cards = [{ id: 'c1', name: 'Cartão' }];
const deps = purchases => ({
  addMonths, formatMonthKey, installmentAmount: instAmount,
  billFor: (id, mk) => cardBill(purchases, id, mk, purchaseInstallmentForMonth)
});

test('compra de dezembro não é dívida em meses anteriores', () => {
  const purchases = [{ id: 'p1', cardId: 'c1', date: '2026-12-15', month: '2026-12', amount: 300, installments: 1 }];
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-11', deps(purchases)), 0);
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-01', deps(purchases)), 0);
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-12', deps(purchases)), 300);
});

test('parcelas futuras contam depois da compra, não antes', () => {
  const purchases = [{ id: 'p1', cardId: 'c1', date: '2026-10-15', month: '2026-10', amount: 300, installments: 3 }];
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-09', deps(purchases)), 0);
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-10', deps(purchases)), 300);
  assert.equal(cardDebtAtMonth(cards, purchases, [], '2026-11', deps(purchases)), 200);
});

test('pagamento parcial no mês da fatura reduz proporcionalmente', () => {
  const purchases = [{ id: 'p1', cardId: 'c1', date: '2026-12-15', month: '2026-12', amount: 200, installments: 1 }];
  const tx = [{ type: 'transfer', toCard: 'c1', cardMonth: '2026-12', status: 'paid', date: '2026-12-20', amount: 50 }];
  assert.equal(cardDebtAtMonth(cards, purchases, tx, '2026-12', deps(purchases)), 150);
});
