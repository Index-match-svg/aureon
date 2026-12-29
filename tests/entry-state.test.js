'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/finance/entry-state.js');
const ES = globalThis.AureonEntryState;
const T = '2026-12-29';
test('confirmado: pago até hoje; previsto: pago futuro ou pendente; vencido: pendente passado', () => {
  assert.equal(ES.classify({ status: 'paid', date: '2026-12-29' }, T), 'confirmado');
  assert.equal(ES.classify({ status: 'paid', date: '2027-01-05' }, T), 'previsto');
  assert.equal(ES.classify({ status: 'pending', date: '2027-01-05' }, T), 'previsto');
  assert.equal(ES.classify({ status: 'pending', date: '2026-12-01' }, T), 'vencido');
});
test('R$ 500 pago no futuro não entra no confirmado, entra no previsto', () => {
  const tx = [{ type: 'expense', status: 'paid', date: '2027-01-10', amount: 500 },
              { type: 'expense', status: 'paid', date: '2026-12-10', amount: 200 }];
  assert.equal(ES.sumConfirmed(tx, 'expense', T), 200);
  assert.equal(ES.sumForecast(tx, 'expense', T), 500);
});
