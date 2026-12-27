'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/card-balance.js');
const { purchaseRemaining } = window.AureonCardBalance;

function calculate(purchase, { currentMonth='2026-03', paid={}, bills={}, purchases=null } = {}) {
  return purchaseRemaining(purchase, {
    startMonth: purchase.month || purchase.date.slice(0,7),
    purchases,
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


test('rateio de centavos preserva o total com três compras iguais', () => {
  const purchases = ['a', 'b', 'c'].map(id => ({
    id, cardId: 'c', date: '2026-03-05', amount: 10, installments: 1
  }));
  const remaining = purchases.map(p => calculate(p, {
    purchases, paid: { '2026-03': 10 }, bills: { '2026-03': 30 }
  }));
  assert.deepEqual(remaining, [6.67, 6.67, 6.66]);
  assert.equal(Math.round(remaining.reduce((sum, value) => sum + value, 0) * 100), 2000);
});

test('rateio com pagamento maior mantém exatamente o saldo aberto', () => {
  const purchases = ['a', 'b', 'c'].map(id => ({
    id, cardId: 'c', date: '2026-03-05', amount: 10, installments: 1
  }));
  const remaining = purchases.map(p => calculate(p, {
    purchases, paid: { '2026-03': 20 }, bills: { '2026-03': 30 }
  }));
  assert.deepEqual(remaining, [3.34, 3.33, 3.33]);
  assert.equal(Math.round(remaining.reduce((sum, value) => sum + value, 0) * 100), 1000);
});

test('rateio é independente da ordem das compras e mantém soma em centavos', () => {
  const purchases = ['c', 'a', 'b'].map(id => ({
    id, cardId: 'c', date: '2026-03-05', amount: 10, installments: 1
  }));
  const sumFor = rows => Math.round(rows.reduce((sum, p) => sum + calculate(p, {
    purchases: rows, paid: { '2026-03': 10 }, bills: { '2026-03': 30 }
  }), 0) * 100);
  assert.equal(sumFor(purchases), 2000);
  assert.equal(sumFor(purchases.slice().reverse()), 2000);
});


test('rateio identifica a compra correta mesmo com outras parcelas fora da fatura', () => {
  const old = { id: 'old', cardId: 'c', date: '2026-01-05', amount: 10, installments: 1 };
  const purchases = [old, ...['a', 'b', 'c'].map(id => ({
    id, cardId: 'c', date: '2026-03-05', amount: 10, installments: 1
  }))];
  const active = purchases.slice(1);
  const remaining = active.map(p => calculate(p, {
    purchases, paid: { '2026-03': 10 }, bills: { '2026-03': 30 }
  }));
  assert.deepEqual(remaining, [6.67, 6.67, 6.66]);
});

test('pagamento de cartão inexistente é rateado uma única vez entre as compras', () => {
  const purchases = ['a', 'b'].map(id => ({
    id, cardId: 'deleted-card', date: '2026-03-05', amount: 100, installments: 1
  }));
  const remaining = purchases.map(p => calculate(p, {
    purchases, paid: { '2026-03': 50 }, bills: { '2026-03': 200 }
  }));
  assert.deepEqual(remaining, [75, 75]);
  assert.equal(Math.round(remaining.reduce((sum, value) => sum + value, 0) * 100), 15000);
});
