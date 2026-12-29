// Aureon — página independente de recuperação (Etapa 1, ponto 1).
// Executa o script real de recuperacao.html com DOM/armazenamentos simulados.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'recuperacao.html'), 'utf8');
const code = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
const tick = () => new Promise(r => setTimeout(r, 20));

function page({ records = [], local = new Map(), idbFails = false, noIdb = false } = {}) {
  const els = {
    status: { textContent: '' },
    exportBtn: { disabled: false, onclick: null }
  };
  const downloads = [];
  const sandbox = {
    console, setTimeout, Promise, Date, JSON, String, Array, Object,
    document: {
      getElementById: id => els[id],
      createElement: () => ({ click() { downloads.push(this); }, remove() {} }),
      body: { appendChild() {} }
    },
    localStorage: { getItem: k => local.has(k) ? local.get(k) : null },
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    URL: { createObjectURL: blob => { downloads.blob = blob; return 'blob:x'; }, revokeObjectURL() {} }
  };
  sandbox.window = sandbox;
  if (!noIdb) {
    sandbox.indexedDB = {
      open() {
        const req = {};
        setImmediate(() => {
          if (idbFails) { req.error = new Error('bloqueado'); req.onerror && req.onerror(); return; }
          req.result = {
            objectStoreNames: { contains: () => true },
            transaction: () => ({ objectStore: () => ({ getAll() {
              const g = {};
              setImmediate(() => { g.result = records; g.onsuccess && g.onsuccess(); });
              return g;
            } }) }),
            close() {}
          };
          req.onsuccess && req.onsuccess();
        });
        return req;
      }
    };
  }
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { els, downloads, local };
}
const main = { id: 'main', tx: [{ id: 'a' }], goals: [], cards: [], purchases: [], recurring: [], meta: { revision: 7 } };

test('lê IndexedDB e localStorage e resume sem alterar nada', async () => {
  const local = new Map([['FinanSmartPersonal_v2', JSON.stringify({ tx: [{ id: 'a' }] })]]);
  const before = new Map(local);
  const p = page({ records: [main, { id: 'snapshot:2026-12-28' }, { id: 'journal', entries: [{}] }], local });
  await tick();
  assert.match(p.els.status.textContent, /1 lançamentos.*revisão 7/);
  assert.match(p.els.status.textContent, /1 snapshot/);
  assert.match(p.els.status.textContent, /localStorage: cópia presente/);
  assert.deepEqual(local, before);
});
test('exportação preserva legível e corrompido, sem gravar', async () => {
  const local = new Map([
    ['FinanSmartPersonal_v2', '{corrompido'],
    ['FinanSmartPersonal_v2_journal', '[]']
  ]);
  const p = page({ records: [main], local });
  await tick();
  p.els.exportBtn.onclick();
  await tick();
  const raw = JSON.parse(p.downloads.blob.text);
  assert.equal(raw.aureonRawExport, 1);
  assert.equal(raw.indexedDB.records[0].id, 'main');
  assert.equal(raw.localStorage['FinanSmartPersonal_v2'].__corruptRawText, '{corrompido');
  assert.match(p.els.status.textContent, /Nada foi alterado/);
});
test('IndexedDB indisponível ou falhando: informa claramente e ainda exporta localStorage', async () => {
  for (const opts of [{ noIdb: true }, { idbFails: true }]) {
    const local = new Map([['FinanSmartPersonal_v2', JSON.stringify({ tx: [] })]]);
    const p = page({ local, ...opts });
    await tick();
    assert.match(p.els.status.textContent, /IndexedDB:/);
    p.els.exportBtn.onclick();
    await tick();
    const raw = JSON.parse(p.downloads.blob.text);
    assert.equal(raw.indexedDB.available, false);
    assert.ok(raw.indexedDB.error);
    assert.ok(raw.localStorage['FinanSmartPersonal_v2']);
  }
});
test('sem dados: informa ausência nas duas fontes', async () => {
  const p = page({ records: [] });
  await tick();
  assert.match(p.els.status.textContent, /sem registro principal/);
  assert.match(p.els.status.textContent, /localStorage: sem cópia/);
});
