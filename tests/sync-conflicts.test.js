// Aureon — sincronização por arquivo e conflitos de revisão (Etapa 2).
// Executa syncConflict/syncConflictMessage/exportSyncFile reais do index.html.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function slice(from, to) {
  const a = html.indexOf(from); const b = html.indexOf(to, a);
  assert.ok(a !== -1 && b !== -1, 'trecho não encontrado: ' + from);
  return html.slice(a, b);
}
// integrityOf + dependências (stableStringify/checksum) e bloco de sync
const code = slice('  // Soma de controle estável', '  async function refreshTrustLists()')
  + slice('  function syncConflict(', '  function renderAbout()');

function app(data) {
  const downloads = [];
  const sandbox = {
    SCHEMA: 5,
    data,
    window: {},
    $: () => null,
    render: () => {},
    save: async () => { sandbox.data.meta.revision = (sandbox.data.meta.revision || 0) + 1; },
    download: (name, content) => downloads.push({ name, content })
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sandbox, downloads };
}
const base = (rev, ids) => ({ tx: ids.map(id => ({ id })), goals: [], cards: [], purchases: [], recurring: [], meta: { revision: rev, updatedAt: '2026-12-28T10:00:00Z' } });

test('arquivo mais novo é reconhecido', () => {
  const { sandbox } = app(base(3, ['a']));
  const c = sandbox.syncConflict(base(3, ['a']), base(5, ['a', 'b']));
  assert.equal(c.kind, 'newer'); assert.equal(c.inRev, 5);
  assert.match(sandbox.syncConflictMessage(c), /mais novo/);
});
test('arquivo mais antigo avisa que volta no tempo', () => {
  const { sandbox } = app(base(5, ['a', 'b']));
  const c = sandbox.syncConflict(base(5, ['a', 'b']), base(3, ['a']));
  assert.equal(c.kind, 'older');
  assert.match(sandbox.syncConflictMessage(c), /mais antigo/);
});
test('mesma revisão e mesmo conteúdo: same', () => {
  const { sandbox } = app(base(4, ['a']));
  const c = sandbox.syncConflict(base(4, ['a']), base(4, ['a']));
  assert.equal(c.kind, 'same');
});
test('mesma revisão, conteúdo diferente: conflito (edição nos dois lados)', () => {
  const { sandbox } = app(base(4, ['a']));
  const c = sandbox.syncConflict(base(4, ['a']), base(4, ['a', 'b']));
  assert.equal(c.kind, 'conflict');
  assert.match(sandbox.syncConflictMessage(c), /CONFLITO/);
});
test('duas instâncias: exportar de A e comparar em B detecta avanço; divergência vira conflito', async () => {
  const a = app(base(2, ['a']));
  await a.sandbox.window.exportSyncFile();
  assert.equal(a.downloads.length, 1);
  const file = JSON.parse(a.downloads[0].content);
  assert.equal(file.aureonSync, 1);
  assert.equal(file.revision, 3); // save incrementou antes de exportar
  assert.match(a.downloads[0].name, /aureon-sync-rev3\.json/);
  const b = app(base(2, ['a']));
  assert.equal(b.sandbox.syncConflict(b.sandbox.data, file.data).kind, 'newer');
  // B editou localmente até a mesma revisão com outro conteúdo
  b.sandbox.data = base(3, ['a', 'x']);
  assert.equal(b.sandbox.syncConflict(b.sandbox.data, file.data).kind, 'conflict');
});
test('exportação com falha ao salvar exporta snapshot íntegro sem revisão otimista', async () => {
  const a = app(base(2, ['a']));
  a.sandbox.save = async () => { throw new Error('falha'); };
  await a.sandbox.window.exportSyncFile();
  const file = JSON.parse(a.downloads[0].content);
  assert.equal(file.revision, 2);
  assert.deepEqual(Array.from(file.data.tx, x => x.id), ['a']);
});
test('revisões ausentes tratadas como zero sem quebrar', () => {
  const { sandbox } = app({});
  const c = sandbox.syncConflict({}, {});
  assert.equal(c.curRev, 0); assert.equal(c.inRev, 0);
});
