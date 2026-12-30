// Aureon — ida e volta do backup: exportar, restaurar e conferir os dados.
// Executa as funções reais do index.html; só tela e armazenamento são simulados.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'backups', 'current-schema-5.json'), 'utf8'));
const plain = value => JSON.parse(JSON.stringify(value));

function extract(startMark, endMark) {
  const start = html.indexOf(startMark);
  const end = html.indexOf(endMark, start + startMark.length);
  assert.ok(start !== -1 && end !== -1, `trecho não encontrado: ${startMark}`);
  return html.slice(start, end);
}

const code = [
  extract('  const _backup = window.AureonBackup.create', '  /* ===== Navegação e Modais'),
  extract('  window.backup = async () => {', '  /* ===== Fase 3.2'),
  extract('  const b64 = buf =>', '  window.backupEncrypted'),
  extract("  $('restoreFile').onchange", '  const testBackupInput')
].join('\n');

// Cria um "aparelho" isolado, com os dados informados.
function device(initial) {
  const elements = {};
  const state = { files: [], toasts: [], confirm: null, saves: 0 };
  const sandbox = {
    window: {}, crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob,
    SCHEMA: 5,
    data: plain(initial),
    $: id => (elements[id] ||= { value: '' }),
    uid: () => webcrypto.randomUUID(),
    today: () => '2026-12-29',
    defaultAccounts: () => [{ name: 'Conta corrente', opening: 0 }],
    billingMonth: date => date.slice(0, 7),
    save: async () => { state.saves += 1; },
    download: (name, content) => state.files.push(content),
    toast: message => state.toasts.push(message),
    render: () => {},
    confirmAction: (title, message, run) => { state.confirm = run; },
    syncConflict: () => null,
    syncConflictMessage: () => '',
    journalBefore: async () => {}
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'js', 'core', 'utils.js'), 'utf8'), sandbox);
  vm.runInContext('var { isValidDate, isValidMonth, centsOk } = window.AureonCoreUtils;', sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'js', 'storage', 'backup.js'), 'utf8'), sandbox);
  vm.runInContext(code, sandbox);

  return {
    sandbox, state,
    data: () => plain(sandbox.data),
    async exportJson() {
      await sandbox.window.backup();
      return state.files.at(-1);
    },
    async restore(text, password = '') {
      sandbox.$('backupPassword').value = password;
      state.confirm = null;
      await sandbox.$('restoreFile').onchange({ target: { files: [{ text: async () => text }], value: 'x' } });
      if (state.confirm) await state.confirm();
      return state.saves > 0;
    }
  };
}

// Todo campo do original precisa chegar igual; campos novos com padrão são aceitos.
function assertKept(original, restored, where = 'data') {
  if (original === null || typeof original !== 'object') {
    assert.strictEqual(restored, original, where);
    return;
  }
  if (Array.isArray(original)) assert.equal(restored.length, original.length, `${where}: quantidade`);
  for (const key of Object.keys(original)) assertKept(original[key], restored[key], `${where}.${key}`);
}

const empty = { tx: [], goals: [], cards: [], purchases: [], accounts: [], meta: {} };
// A fixture não traz transferências nem pagamento de fatura: acrescentados aqui.
const original = {
  ...fixture.data,
  tx: [
    ...fixture.data.tx,
    { id: 'rt-transfer', type: 'transfer', amount: 100.55, date: '2026-12-08', description: 'Transferência',
      category: 'Transferência', account: 'Conta corrente', toAccount: 'Poupança', status: 'paid' },
    { id: 'rt-invoice', type: 'transfer', amount: 200, date: '2026-12-20', description: 'Fatura',
      category: 'Fatura do cartão', account: 'Conta corrente', toCard: 'current-card-001', cardMonth: '2026-12', status: 'pending' }
  ],
  meta: { ...fixture.data.meta, userName: 'Pessoa Teste', categoryRules: { lanche: 'Alimentação' } }
};
const PASSWORD = 'senha-ficticia-123';

test('backup sem criptografia: os dados voltam iguais', async () => {
  const text = await device(original).exportJson();
  const target = device(empty);
  assert.equal(await target.restore(text), true);

  const expected = plain(original);
  delete expected.meta.updatedAt;
  const restored = target.data();
  assertKept(expected, restored);
  assert.ok(restored.meta.lastBackupAt);
  assert.equal(restored.meta.quarantine, undefined);
});

test('restaurar duas vezes não altera os dados', async () => {
  const first = device(empty);
  await first.restore(JSON.stringify({ version: 5, data: original }));
  const second = device(empty);
  await second.restore(await first.exportJson());

  const a = first.data(), b = second.data();
  delete a.meta.lastBackupAt;
  delete b.meta.lastBackupAt;
  assert.deepStrictEqual(b, a);
});

test('backup criptografado: os dados voltam iguais', async () => {
  const source = device(original);
  const encrypted = await source.sandbox.encryptBackup(PASSWORD, source.sandbox.data);
  const text = JSON.stringify(encrypted);
  assert.ok(!text.includes('Salário'), 'o arquivo não pode conter texto legível');

  const target = device(empty);
  assert.equal(await target.restore(text, PASSWORD), true);
  assertKept(original, target.data());
});

test('backup criptografado: senha errada ou arquivo adulterado não altera nada', async () => {
  const source = device(original);
  const encrypted = plain(await source.sandbox.encryptBackup(PASSWORD, source.sandbox.data));
  const first = encrypted.payload[0] === 'A' ? 'B' : 'A';
  const tampered = { ...encrypted, payload: first + encrypted.payload.slice(1) };

  for (const [file, password] of [[encrypted, 'senha-errada-123'], [tampered, PASSWORD], [encrypted, '']]) {
    const target = device(empty);
    assert.equal(await target.restore(JSON.stringify(file), password), false);
    assert.deepStrictEqual(target.data(), empty);
  }
});

test('backup de versão mais nova é recusado sem alterar nada', async () => {
  const target = device(empty);
  assert.equal(await target.restore(JSON.stringify({ ...fixture, version: 6 })), false);
  assert.deepStrictEqual(target.data(), empty);
});
