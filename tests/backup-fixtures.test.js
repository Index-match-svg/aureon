// Aureon — fixtures de compatibilidade dos backups (Etapa 0).
// Executar com: node --test tests/backup-fixtures.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const fixturePath = name => path.join(__dirname, 'fixtures', 'backups', name);
const readFixture = name => JSON.parse(fs.readFileSync(fixturePath(name), 'utf8'));

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const start = html.indexOf('  function validateBackup(d) {');
const end = html.indexOf('\n\n  function normalizeData(obj) {', start);
assert.notEqual(start, -1, 'validateBackup deve existir no index.html');
assert.notEqual(end, -1, 'normalizeData deve seguir validateBackup no index.html');

const sandbox = { window: {}, crypto: { randomUUID: () => 'fixture-test-uuid' } };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, 'js', 'core', 'utils.js'), 'utf8'),
  sandbox,
  { filename: 'js/core/utils.js' }
);
const utils = sandbox.window.AureonCoreUtils;
sandbox.SCHEMA = 5;
sandbox.isValidDate = utils.isValidDate;
sandbox.isValidMonth = utils.isValidMonth;
sandbox.centsOk = utils.centsOk;
vm.runInContext(html.slice(start, end), sandbox, { filename: 'index.html#validateBackup' });

function validateFixture(name) {
  const envelope = readFixture(name);
  assert.ok(envelope && typeof envelope === 'object' && !Array.isArray(envelope));
  assert.ok(envelope.data && typeof envelope.data === 'object');
  assert.ok(Number(envelope.version) <= sandbox.SCHEMA, 'versão do envelope não pode ser futura');
  return { envelope, errors: Array.from(sandbox.validateBackup(envelope.data)) };
}

test('backup legado schema 4 é aceito sem campos adicionados no schema 5', () => {
  const { envelope, errors } = validateFixture('legacy-schema-4.json');
  assert.equal(envelope.data.schema, 4);
  assert.equal(errors.length, 0, errors.join('; '));
});

test('backup atual schema 5 é aceito com a estrutura completa', () => {
  const { envelope, errors } = validateFixture('current-schema-5.json');
  assert.equal(envelope.data.schema, 5);
  assert.equal(errors.length, 0, errors.join('; '));
});

test('backup inválido é rejeitado com erros de valor e data', () => {
  const { envelope, errors } = validateFixture('invalid-schema-5.json');
  assert.equal(envelope.data.schema, 5);
  assert.ok(errors.some(error => error.includes('Valor inválido em lançamento.')), errors.join('; '));
  assert.ok(errors.some(error => error.includes('Data inválida em lançamento')), errors.join('; '));
});
