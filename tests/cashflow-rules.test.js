'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/cashflow-rules.js');
const { cashEffect } = window.AureonCashflowRules;
const accounts = new Set(['Conta A', 'Conta B']);

test('receitas aumentam e despesas reduzem o caixa', () => {
  assert.equal(cashEffect({ type: 'income', amount: 125.5 }, accounts), 125.5);
  assert.equal(cashEffect({ type: 'expense', amount: 40 }, accounts), -40);
});

test('pagamento de cartão pendente fica na fatura, sem duplicar saída', () => {
  assert.equal(cashEffect({ type: 'transfer', toCard: 'card-1', status: 'pending', amount: 90 }, accounts), null);
});

test('pagamento de cartão já agendado sai do caixa no mês do pagamento', () => {
  assert.equal(cashEffect({ type: 'transfer', toCard: 'card-1', status: 'paid', amount: 90 }, accounts), -90);
  assert.equal(cashEffect({ type: 'transfer', toCard: 'card-1', status: 'scheduled', amount: 90 }, accounts), -90);
});

test('transferência entre duas contas conhecidas é neutra no total', () => {
  assert.equal(cashEffect({ type: 'transfer', account: 'Conta A', toAccount: 'Conta B', amount: 75 }, accounts), null);
});

test('transferência de conta conhecida para destino externo reduz o caixa', () => {
  assert.equal(cashEffect({ type: 'transfer', account: 'Conta A', toAccount: 'Conta externa', amount: 30 }, accounts), -30);
});

test('transferência de origem externa para conta conhecida aumenta o caixa', () => {
  assert.equal(cashEffect({ type: 'transfer', account: 'Conta externa', toAccount: 'Conta B', amount: 30 }, accounts), 30);
});

test('transferência sem conta conhecida e tipo desconhecido não afetam o caixa', () => {
  assert.equal(cashEffect({ type: 'transfer', account: 'X', toAccount: 'Y', amount: 30 }, accounts), null);
  assert.equal(cashEffect({ type: 'other', amount: 30 }, accounts), null);
});

test('valor inválido mantém a conversão numérica original para zero', () => {
  assert.equal(cashEffect({ type: 'income', amount: 'inválido' }, accounts), 0);
});
