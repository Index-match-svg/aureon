'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/card-balance.js');
const { purchaseRemaining } = window.AureonCardBalance;

function calculate(purchase, { currentMonth='2026-03', paid={}, bills={} } = {}) {
  return purchaseRemaining(purchase, {
    startMonth: purchase.month || purchase.date.slice(0,7),
    currentMonth,
    addMonths(key, offset) {
      const [y,m]=key.split('-').map(Number);
      const d=new Date(y,m-1+offset,1);
      return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    },
    installmentAmount(p,i) {
      const total=Math.max(1,Number(p.installments)||1);
      const cents=Math.round(Number(p.amount)*100);
      const base=Math.floor(cents/total);
      return (base+(i===total-1?cents-base*total:0))/100;
    },
    paidTotal(card,month) { return paid[month] || 0; },
    billTotal(card,month) { return Object.hasOwn(bills,month) ? bills[month] : null; }
  });
}

test('parcelas futuras e do mês atual permanecem comprometidas',()=>{
  assert.equal(calculate({id:'p',cardId:'c',date:'2026-03-05',amount:300,installments:3}),300);
});

test('meses anteriores sem pagamento registrado são presumidos quitados',()=>{
  assert.equal(calculate({cardId:'c',date:'2026-01-05',amount:300,installments:3}),100);
});

test('pagamento parcial rateia a parcela proporcionalmente ao saldo da fatura',()=>{
  assert.equal(calculate({cardId:'c',date:'2026-03-05',amount:300,installments:3},{paid:{'2026-03':50},bills:{'2026-03':100}}),250);
});

test('pagamento integral ou superior não deixa saldo comprometido negativo',()=>{
  assert.equal(calculate({cardId:'c',date:'2026-03-05',amount:300,installments:3},{paid:{'2026-03':120},bills:{'2026-03':100}}),200);
});

test('sem cartão associado usa o valor integral das parcelas atuais e futuras',()=>{
  assert.equal(calculate({date:'2026-03-05',amount:90,installments:3}),90);
});

test('valores monetários são tratados em centavos',()=>{
  assert.equal(calculate({cardId:'c',date:'2026-03-05',amount:100,installments:3}),100);
});
