'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/account-balance.js');
const { accountBalance } = window.AureonAccountBalance;
const today = '2026-12-26';

test('usa o saldo inicial quando não há movimentações', () => {
  assert.equal(accountBalance({ name: 'Conta A', opening: 125.75 }, [], today), 125.75);
});

test('soma receitas e subtrai despesas realizadas na conta', () => {
  const tx = [
    { type: 'income', account: 'Conta A', amount: 250 },
    { type: 'expense', account: 'Conta A', amount: 80.5 }
  ];
  assert.equal(accountBalance({ name: 'Conta A', opening: 100 }, tx, today), 269.5);
});

test('transferência entre contas debita a origem e credita o destino', () => {
  const tx = [{ type: 'transfer', account: 'Conta A', toAccount: 'Conta B', amount: 35.25 }];
  assert.equal(accountBalance({ name: 'Conta A', opening: 100 }, tx, today), 64.75);
  assert.equal(accountBalance({ name: 'Conta B', opening: 10 }, tx, today), 45.25);
});

test('ignora lançamentos pendentes', () => {
  const tx = [
    { type: 'income', account: 'Conta A', amount: 50, status: 'pending' },
    { type: 'expense', account: 'Conta A', amount: 20, status: 'pending' },
    { type: 'transfer', account: 'Conta A', toAccount: 'Conta B', amount: 10, status: 'pending' }
  ];
  assert.equal(accountBalance({ name: 'Conta A', opening: 100 }, tx, today), 100);
});

test('ignora lançamentos com data futura', () => {
  const tx = [
    { type: 'income', account: 'Conta A', amount: 50, date: '2026-12-27' },
    { type: 'expense', account: 'Conta A', amount: 20, date: '2027-01-01' }
  ];
  assert.equal(accountBalance({ name: 'Conta A', opening: 100 }, tx, today), 100);
});

test('inclui lançamentos na própria data de referência', () => {
  const tx = [{ type: 'income', account: 'Conta A', amount: 25, date: today }];
  assert.equal(accountBalance({ name: 'Conta A', opening: 100 }, tx, today), 125);
});

test('mantém precisão em centavos inteiros', () => {
  const tx = [
    { type: 'income', account: 'Conta A', amount: 0.1 },
    { type: 'income', account: 'Conta A', amount: 0.2 },
    { type: 'expense', account: 'Conta A', amount: 0.1 }
  ];
  assert.equal(accountBalance({ name: 'Conta A', opening: 0 }, tx, today), 0.2);
});

test('valores inválidos e ausentes seguem a conversão original para zero', () => {
  const tx = [{ type: 'income', account: 'Conta A', amount: 'inválido' }];
  assert.equal(accountBalance({ name: 'Conta A', opening: 'inválido' }, tx, today), 0);
});

test('considera contas com o mesmo nome pelo nome, preservando o comportamento anterior', () => {
  const tx = [{ type: 'income', account: 'Conta A', amount: 15 }];
  assert.equal(accountBalance({ name: 'Conta A', opening: 5 }, tx, today), 20);
});
