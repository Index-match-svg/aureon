'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../js/finance/import-rules.js');
const { classifyImportRow, classifyImportBatch, classifyImportRows } = window.AureonImportRules;

const pending = [
  { id: 'p1', status: 'pending', type: 'expense', date: '2026-12-10', amount: 50 },
  { id: 'p2', status: 'pending', type: 'income', date: '2026-12-11', amount: 100 }
];

test('classifica duplicidade por identificador externo', () => {
  assert.equal(classifyImportRow({ externalId: 'abc', amount: -20 }, [{ externalId: 'abc' }]), 'duplicate');
});

test('concilia pendente somente com mesma direção, data e valor', () => {
  assert.equal(classifyImportRow({ amount: -50, date: '2026-12-10' }, pending), 'reconcile');
  assert.equal(classifyImportRow({ amount: 50, date: '2026-12-10' }, pending), 'new');
  assert.equal(classifyImportRow({ amount: -50, date: '2026-12-12' }, pending), 'new');
});

test('reconhece pagamento de fatura e transferência', () => {
  assert.equal(classifyImportRow({ amount: -100, description: 'Pagamento cartao' }), 'card_payment');
  assert.equal(classifyImportRow({ amount: -100, description: 'PGTO CARTAO' }), 'card_payment');
  assert.equal(classifyImportRow({ amount: -25, description: 'TRANSF entre contas' }), 'transfer');
});

test('reconhece pagamento de fatura com acentos em descrições bancárias', () => {
  assert.equal(classifyImportRow({ amount: -100, description: 'Pagamento cartão' }), 'card_payment');
  assert.equal(classifyImportRow({ amount: -100, description: 'PGTO CARTÃO' }), 'card_payment');
  assert.deepEqual(
    classifyImportRows([
      { amount: -100, description: 'Pagamento cartão' },
      { amount: -100, description: 'PGTO CARTÃO' }
    ]),
    ['card_payment', 'card_payment']
  );
});

test('classifica entradas comuns como novas', () => {
  assert.equal(classifyImportRow({ amount: 120, description: 'Salário' }), 'new');
  assert.equal(classifyImportRow({ amount: -30, description: 'Mercado' }), 'new');
});

test('detecta identificadores repetidos dentro do próprio lote', () => {
  const rows = [
    { externalId: 'x1', amount: -10, date: '2026-12-01' },
    { externalId: 'x1', amount: -10, date: '2026-12-01' }
  ];
  assert.deepEqual(classifyImportRows(rows), ['new', 'duplicate']);
});

test('cada pendente é conciliado no máximo uma vez no lote', () => {
  const rows = [
    { amount: -50, date: '2026-12-10' },
    { amount: -50, date: '2026-12-10' }
  ];
  assert.deepEqual(classifyImportBatch(rows, pending), [
    { classification: 'reconcile', reconcileId: 'p1' },
    { classification: 'new' }
  ]);
});

test('lote preserva a prioridade: duplicidade, conciliação, pagamento e transferência', () => {
  const rows = [
    { externalId: 'old', amount: -50, date: '2026-12-10' },
    { amount: -50, date: '2026-12-10' },
    { amount: -100, description: 'Pagamento fatura' },
    { amount: -25, description: 'Transferência' }
  ];
  const existing = [{ externalId: 'old' }, pending[0]];
  assert.deepEqual(classifyImportRows(rows, existing), ['duplicate', 'reconcile', 'card_payment', 'transfer']);
});

test('não altera as linhas ou os lançamentos existentes', () => {
  const rows = [{ amount: -50, date: '2026-12-10' }];
  const originalRows = structuredClone(rows);
  const originalPending = structuredClone(pending);
  classifyImportBatch(rows, pending);
  assert.deepEqual(rows, originalRows);
  assert.deepEqual(pending, originalPending);
});
