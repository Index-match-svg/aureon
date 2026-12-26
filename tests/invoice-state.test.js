'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/invoice-state.js');
const { invoiceState } = window.AureonInvoiceState;
const make = (overrides = {}) => invoiceState({
  bill: 100, paid: 0, committed: 0, due: '2026-12-20', today: '2026-12-15',
  ...overrides
});

test('fatura aberta mantém o valor integral em aberto', () => {
  assert.deepEqual({ bill: make().bill, paid: make().paid, committed: make().committed,
    open: make().open, status: make().status }, {
    bill: 100, paid: 0, committed: 0, open: 100, status: 'aberta'
  });
});

test('pagamento parcial reduz o aberto e marca fatura parcial', () => {
  const state = make({ paid: 30, committed: 30 });
  assert.equal(state.open, 70);
  assert.equal(state.status, 'parcial');
});

test('pagamento agendado compromete a fatura sem contar como pago', () => {
  const state = make({ paid: 0, committed: 100 });
  assert.equal(state.open, 0);
  assert.equal(state.paid, 0);
  assert.equal(state.status, 'agendada');
});

test('pagamento efetivo integral marca a fatura como paga', () => {
  const state = make({ paid: 100, committed: 100 });
  assert.equal(state.open, 0);
  assert.equal(state.status, 'paga');
});

test('pagamento acima do valor não cria saldo negativo', () => {
  const state = make({ paid: 120, committed: 120 });
  assert.equal(state.open, 0);
  assert.equal(state.status, 'agendada');
  assert.equal(make({ bill: 10, paid: 12, committed: 12 }).status, 'paga');
});

test('fatura sem parcelas mantém estado sem-fatura', () => {
  const state = make({ bill: 0, paid: 0, committed: 0 });
  assert.equal(state.open, 0);
  assert.equal(state.status, 'sem-fatura');
});

test('fatura aberta vencida usa a data de referência informada', () => {
  const state = make({ due: '2026-12-10', today: '2026-12-15' });
  assert.equal(state.status, 'vencida');
  assert.equal(state.overdue, true);
});

test('valores monetários são consolidados em centavos', () => {
  const state = make({ bill: 10.01, paid: 3.33, committed: 3.33 });
  assert.equal(state.bill, 10.01);
  assert.equal(state.paid, 3.33);
  assert.equal(state.open, 6.68);
});

test('fatura totalmente comprometida com pagamento acima da fatura não fica negativa', () => {
  const state = make({ bill: 10, paid: 8, committed: 12 });
  assert.equal(state.open, 0);
  assert.equal(state.status, 'paga');
});
