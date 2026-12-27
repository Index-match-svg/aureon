'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/movement-filters.js');
const { normalizeMovementSearch, filterMovementTransactions } = window.AureonMovementFilters;

const deps = {
  formatMonthKey: date => String(date || '').slice(0, 7),
  money: value => 'R$ ' + Number(value).toFixed(2).replace('.', ',')
};
const rows = [
  { id: '1', type: 'expense', category: 'Alimentação', amount: 35.5, date: '2026-12-05', description: 'Café da manhã', account: 'Conta corrente' },
  { id: '2', type: 'income', category: 'Salário', amount: 2500, date: '2026-12-10', description: 'Pagamento', account: 'Conta corrente' },
  { id: '3', type: 'expense', category: 'Transporte', amount: 20, date: '2026-11-28', description: 'Combustível', account: 'Carteira', status: 'pending', toAccount: 'Poupança' }
];
const all = { type: 'all', category: 'all', status: 'all', period: 'all', query: '' };
const filter = (filters, data = rows, month = '2026-12') =>
  filterMovementTransactions(data, { ...all, ...filters }, month, deps).map(x => x.id);

test('normaliza acentos, caixa e espaços sem alterar pontuação', () => {
  assert.equal(normalizeMovementSearch('  CAFÉ  '), 'cafe');
  assert.equal(normalizeMovementSearch('São-Paulo'), 'sao-paulo');
  assert.equal(normalizeMovementSearch(null), '');
});

test('filtra por tipo, categoria e status, mantendo status ausente como pago', () => {
  assert.deepEqual(filter({ type: 'expense' }), ['1', '3']);
  assert.deepEqual(filter({ category: 'Salário' }), ['2']);
  assert.deepEqual(filter({ status: 'paid' }), ['1', '2']);
  assert.deepEqual(filter({ status: 'pending' }), ['3']);
});

test('filtra pelo mês selecionado somente quando o período é mês', () => {
  assert.deepEqual(filter({ period: 'month' }), ['1', '2']);
  assert.deepEqual(filter({ period: 'all' }), ['1', '2', '3']);
});

test('busca sem diferenciar acentos ou caixa em descrição e categoria', () => {
  assert.deepEqual(filter({ query: 'CAFE' }), ['1']);
  assert.deepEqual(filter({ query: 'SALARIO' }), ['2']);
});

test('busca por conta, conta de destino e valor formatado', () => {
  assert.deepEqual(filter({ query: 'corrente' }), ['1', '2']);
  assert.deepEqual(filter({ query: 'poupanca' }), ['3']);
  assert.deepEqual(filter({ query: 'R$ 35,50' }), ['1']);
});

test('busca por data em formato ISO ou brasileiro', () => {
  assert.deepEqual(filter({ query: '2026-12-05' }), ['1']);
  assert.deepEqual(filter({ query: '05/12/2026' }), ['1']);
});

test('combina critérios sem mutar a lista original', () => {
  const input = rows.slice();
  assert.deepEqual(filter({ type: 'expense', status: 'paid', period: 'month', query: 'cafe' }), ['1']);
  assert.deepEqual(input, rows);
});

test('retorna lista vazia quando nenhum lançamento corresponde', () => {
  assert.deepEqual(filter({ query: 'inexistente' }), []);
});
test('busca por valor com espaço comum após o símbolo da moeda', () => {
  const nonBreakingSpace = '\u00a0';
  const moneyWithNbsp = value => 'R$' + nonBreakingSpace + Number(value).toFixed(2).replace('.', ',');
  const data = [{ id: '10', type: 'expense', category: 'Casa', amount: 10, date: '2026-12-12', description: 'Conta' }];
  const result = filterMovementTransactions(data, { ...all, query: 'R$ 10' }, '2026-12', {
    formatMonthKey: deps.formatMonthKey,
    money: moneyWithNbsp
  });
  assert.deepEqual(result.map(x => x.id), ['10']);
});
