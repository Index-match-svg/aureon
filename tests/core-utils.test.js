// Testes de regressão dos utilitários extraídos da Aureon v13.6.0.
// Executar com: node --test tests/core-utils.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, Date, Math, Number, String, Object, Array, RegExp, isNaN, crypto: { randomUUID: () => 'test-uuid' } };
vm.runInNewContext(fs.readFileSync('js/core/utils.js', 'utf8'), context);
const u = context.window.AureonCoreUtils;

test('parseMoney preserva formatos BRL e entradas inválidas', () => {
  assert.equal(u.parseMoney('1.234,56'), 1234.56);
  assert.equal(u.parseMoney('100,50'), 100.5);
  assert.equal(u.parseMoney('100.50'), 100.5);
  assert.equal(u.parseMoney('(1.234,56)'), -1234.56);
  assert.ok(Number.isNaN(u.parseMoney('12.34,56')));
  assert.ok(Number.isNaN(u.parseMoney('10,999')));
  assert.ok(Number.isNaN(u.parseMoney('1e3')));
});

test('month key and month arithmetic preserve legacy behavior', () => {
  assert.equal(u.formatMonthKey('2026-12-25'), '2026-12');
  assert.equal(u.formatMonthKey(new Date(2026, 11, 25)), '2026-12');
  assert.equal(u.addMonths('2026-12', 1), '2027-01');
  assert.equal(u.addMonths('2027-01', -1), '2026-12');
  assert.equal(u.diffMonths('2026-12', '2027-02'), 2);
});

test('date and month validation reject impossible values', () => {
  assert.equal(u.isValidDate('2024-02-29'), true);
  assert.equal(u.isValidDate('2025-02-29'), false);
  assert.equal(u.isValidDate('2026-13-01'), false);
  assert.equal(u.isValidMonth('2026-12'), true);
  assert.equal(u.isValidMonth('2026-13'), false);
});

test('escaping and CSV formula protection remain active', () => {
  assert.equal(u.esc('<script>'), '&lt;script&gt;');
  assert.equal(u.csvSafe('=1+1'), '"\'=1+1"');
});

test('sortTxDesc returns a sorted copy without mutating input', () => {
  const input = [{date:'2026-01-01',id:'a'},{date:'2026-02-01',id:'b'}];
  const output = u.sortTxDesc(input);
  assert.equal(output[0].id, 'b');
  assert.equal(input[0].id, 'a');
});


test('sortTxDesc desempata importações sem createdAt por conteúdo, não por UUID', () => {
  const input = [
    { date: '2026-12-10', id: 'z-random', description: 'Zebra', amount: 10, type: 'expense' },
    { date: '2026-12-10', id: 'a-random', description: 'Água', amount: 20, type: 'expense' },
    { date: '2026-12-10', id: 'm-random', description: 'Mercado', amount: 5, type: 'expense' }
  ];
  const first = u.sortTxDesc(input).map(x => x.description);
  const second = u.sortTxDesc(input.slice().reverse()).map(x => x.description);
  assert.deepEqual(first, ['Água', 'Mercado', 'Zebra']);
  assert.deepEqual(second, first);
  assert.deepEqual(input.map(x => x.id), ['z-random', 'a-random', 'm-random']);
});
