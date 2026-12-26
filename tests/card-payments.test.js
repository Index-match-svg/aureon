'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/card-payments.js');
const P = window.AureonCardPayments;
const rows = [
  { type:'transfer', toCard:'c1', cardMonth:'2026-01', amount:40, date:'2026-01-10', status:'paid' },
  { type:'transfer', toCard:'c1', cardMonth:'2026-01', amount:10.25, date:'2026-02-10', status:'paid' },
  { type:'transfer', toCard:'c1', cardMonth:'2026-01', amount:5, date:'2026-01-20', status:'pending' },
  { type:'transfer', toCard:'c2', cardMonth:'2026-01', amount:90, date:'2026-01-10', status:'paid' },
  { type:'income', toCard:'c1', cardMonth:'2026-01', amount:7, date:'2026-01-10', status:'paid' }
];

test('pagamentos efetivos respeitam data de hoje, cartão e fatura', () => {
  assert.deepEqual(P.paymentsFor(rows,'c1','2026-01','2026-01-31').map(x=>x.amount), [40]);
  assert.deepEqual(P.paymentsFor(rows,'c1','2026-01','2026-02-10').map(x=>x.amount), [40,10.25]);
});

test('pagamentos futuros não reduzem o total efetivamente pago', () => {
  assert.equal(P.paidTotal(rows,'c1','2026-01','2026-01-31'),40);
});

test('compromisso inclui pagamento futuro, mas ignora pendente e outros cartões', () => {
  assert.equal(P.committedTotal(rows,'c1','2026-01'),50.25);
});

test('soma valores em centavos sem acumular erro de ponto flutuante', () => {
  const tx = [1,2,3].map(amount=>({type:'transfer',toCard:'c',cardMonth:'2026-04',amount:0.1,status:'paid'}));
  assert.equal(P.committedTotal(tx,'c','2026-04'),0.3);
});

test('meses de fatura paga incluem compromisso agendado não pendente', () => {
  assert.deepEqual([...P.paidInvoiceMonths(rows,'c1')], ['2026-01']);
  assert.deepEqual([...P.paidInvoiceMonths(null,'c1')], []);
});

test('lista ausente retorna resultados vazios e totais zero', () => {
  assert.deepEqual(P.paymentsFor(null,'c1','2026-01','2026-01-31'), []);
  assert.equal(P.committedTotal(null,'c1','2026-01'),0);
  assert.equal(P.paidTotal(null,'c1','2026-01','2026-01-31'),0);
});
