// Testes puros das regras de agenda de recorrências.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, Date, Math, Number, String, Object, Array, RegExp };
vm.runInNewContext(fs.readFileSync('js/core/utils.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/finance/recurring-rules.js', 'utf8'), context);
const r = context.window.AureonRecurringRules;

test('chave de recorrência mantém o identificador e o mês', () => {
  assert.equal(r.recurringKey('abc', '2026-03'), 'abc|2026-03');
});

test('data recorrente limita o dia ao último dia do mês', () => {
  assert.equal(r.recurringDate('2026-02', 31), '2026-02-28');
  assert.equal(r.recurringDate('2024-02', 31), '2024-02-29');
  assert.equal(r.recurringDate('2026-04', 0), '2026-04-01');
  assert.equal(r.recurringDate('inválido', 10), '');
});

test('agenda respeita início, fim e pausa', () => {
  const rule = { active: true, startMonth: '2026-02', endMonth: '2026-04' };
  assert.equal(r.isScheduledForMonth(rule, '2026-01'), false);
  assert.equal(r.isScheduledForMonth(rule, '2026-02'), true);
  assert.equal(r.isScheduledForMonth(rule, '2026-04'), true);
  assert.equal(r.isScheduledForMonth(rule, '2026-05'), false);
  assert.equal(r.isScheduledForMonth({...rule, active:false}, '2026-03'), false);
});

test('ocorrência já gerada ou registrada não duplica', () => {
  const rule = { id:'abc', generated:['2026-02'] };
  assert.equal(r.hasOccurrence(rule, '2026-02', []), true);
  assert.equal(r.hasOccurrence({...rule, generated:[]}, '2026-03',
    [{recurringKey:'abc|2026-03'}]), true);
  assert.equal(r.hasOccurrence({...rule, generated:[]}, '2026-03', []), false);
});
