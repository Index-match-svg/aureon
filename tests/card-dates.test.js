// Testes das regras puras de calendário e parcelamento de cartão.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, Date, Math, Number, String, Object, Array, RegExp };
vm.runInNewContext(fs.readFileSync('js/core/utils.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/finance/card-dates.js', 'utf8'), context);
const c = context.window.AureonCardDates;

test('parcelas distribuem centavos e ajustam a última', () => {
  const p = {amount:100,installments:3,date:'2026-01-10'};
  assert.deepEqual([0,1,2].map(i=>c.instAmount(p,i)), [33.33,33.33,33.34]);
  assert.equal(c.instAmount(p,-1),0);
  assert.equal(c.instAmount(p,3),0);
});

test('parcela mensal respeita mês inicial e quantidade', () => {
  const p = {amount:100,installments:2,date:'2026-01-10'};
  assert.equal(c.purchaseInstallmentForMonth(p,'2026-01'),50);
  assert.equal(c.purchaseInstallmentForMonth(p,'2026-02'),50);
  assert.equal(c.purchaseInstallmentForMonth(p,'2026-03'),0);
  assert.equal(c.purchaseInstallmentForMonth(p,'2025-12'),0);
});

test('vencimento considera relação entre fechamento e vencimento', () => {
  assert.equal(c.dueDate({close:20,due:10},'2026-01'),'2026-01-10');
  assert.equal(c.dueDate({close:25,due:10},'2026-01'),'2026-02-10');
  assert.equal(c.dueDate({close:10,due:31},'2026-02'),'2026-02-28');
});

test('mês da fatura considera dia de fechamento e fevereiro', () => {
  assert.equal(c.billingMonth('2026-01-19',{close:20}),'2026-01');
  assert.equal(c.billingMonth('2026-01-20',{close:20}),'2026-02');
  assert.equal(c.billingMonth('2026-02-28',{close:31}),'2026-03');
  assert.equal(c.billingMonth('2026-02-28',null),'2026-02');
});

test('pagamento não pode ser zero, negativo ou exceder o aberto', () => {
  assert.equal(c.validateInvoicePayment(50,50),true);
  assert.equal(c.validateInvoicePayment(50.01,50),false);
  assert.equal(c.validateInvoicePayment(0,50),false);
  assert.equal(c.validateInvoicePayment(-1,50),false);
});
