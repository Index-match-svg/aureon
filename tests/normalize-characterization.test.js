// Etapa 4 PR 1: caracterização de normalizeData/validateBackup (comportamento atual).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function extract(a, b) { const s = html.indexOf(a); const e = html.indexOf(b, s + a.length); assert.ok(s !== -1 && e !== -1, a); return html.slice(s, e); }
const sandbox = { window: {}, data: null, lastDropped: 0, SCHEMA: 5, uid: () => 'uid-' + Math.random().toString(36).slice(2), today: () => '2026-12-29',
  defaultAccounts: () => [{ name: 'Conta corrente', opening: 0 }], billingMonth: d => d.slice(0, 7), Date, Math, Number, String, Object, Array, Set, RegExp, isNaN, crypto: { randomUUID: () => 'u' } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'js/core/utils.js'), 'utf8'), sandbox);
vm.runInContext('var { isValidDate, isValidMonth, centsOk } = window.AureonCoreUtils;', sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'js/storage/backup.js'), 'utf8'), sandbox);
vm.runInContext(extract('  const _backup = window.AureonBackup.create', '  /* ===== Navegação e Modais'), sandbox);
const validateBackup = vm.runInContext('validateBackup', sandbox);
const normalizeData = d => { sandbox.normalizeData(d); return sandbox.data; };
const base = () => ({ schema: 5, tx: [], goals: [], cards: [], purchases: [], accounts: [{ name: 'Conta corrente', opening: 0 }] });

test('validateBackup: schema futuro recusado, estrutura inválida recusada', () => {
  assert.match(validateBackup({ ...base(), schema: 6 })[0], /versão mais nova/);
  assert.match(validateBackup(null)[0], /Estrutura/);
  assert.deepEqual([...validateBackup(base())], []);
});
test('validateBackup: ID duplicado e valor inválido', () => {
  const d = base(); d.tx = [{ id: 'a', type: 'expense', amount: 10, date: '2026-12-01' }, { id: 'a', type: 'expense', amount: -1, date: '2026-12-01' }];
  const errs = validateBackup(d).join(' ');
  assert.match(errs, /ID duplicado/); assert.match(errs, /Valor inválido/);
});
test('normalizeData: inválido vai para quarentena, não some', () => {
  const d = base(); d.tx = [{ id: 'x', type: 'expense', amount: 'abc', date: '2026-12-01', description: 'ruim' }];
  const n = normalizeData(d);
  assert.equal(n.tx.length, 0);
  assert.ok(n.meta.quarantine.length >= 1);
});
test('normalizeData: contas fantasma legadas sem saldo removidas, com saldo preservadas', () => {
  const d = base(); d.accounts = [{ name: 'Transferência', opening: 0 }, { name: 'Cartão de crédito', opening: 50 }, { name: 'Conta corrente', opening: 0 }];
  const names = normalizeData(d).accounts.map(a => a.name);
  assert.ok(!names.includes('Transferência')); assert.ok(names.includes('Cartão de crédito'));
});
test('normalizeData: IDs duplicados ganham IDs únicos', () => {
  const d = base(); d.tx = [1, 2].map(() => ({ id: 'dup', type: 'income', amount: 10, date: '2026-12-01', description: 'a', category: 'Outros', account: 'Conta corrente' }));
  const ids = normalizeData(d).tx.map(x => x.id);
  assert.equal(new Set(ids).size, 2);
});
