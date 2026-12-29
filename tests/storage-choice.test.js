// Aureon — qual cópia dos dados vale (chooseStored e choosePrimary).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extract(name) {
  const start = html.indexOf(`  function ${name}(`);
  const end = html.indexOf('\n  }\n', start);
  assert.ok(start !== -1 && end !== -1, `${name} deve existir no index.html`);
  return html.slice(start, end + 4);
}
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(extract('chooseStored') + extract('choosePrimary'), sandbox);
const { chooseStored, choosePrimary } = sandbox;

const copy = ({ revision, updatedAt, storagePrimary, schema = 5, tx = 1 } = {}) => ({
  schema,
  meta: { revision, updatedAt, storagePrimary },
  tx: Array.from({ length: tx }, (_, i) => ({ id: String(i) }))
});

// O vencedor precisa ser o mesmo em qualquer uma das duas posições.
function winsEitherSide(winner, loser) {
  assert.equal(chooseStored(winner, loser), winner);
  assert.equal(chooseStored(loser, winner), winner);
}

test('chooseStored: usa a única cópia existente', () => {
  const a = copy();
  assert.equal(chooseStored(a, null), a);
  assert.equal(chooseStored(null, a), a);
  assert.equal(chooseStored(null, null), null);
});

test('chooseStored: revisão maior vence data, schema e quantidade', () => {
  winsEitherSide(
    copy({ revision: 3, updatedAt: '2026-01-01', schema: 4, tx: 0 }),
    copy({ revision: 2, updatedAt: '2026-12-01', schema: 5, tx: 9 }));
});

test('chooseStored: com a mesma revisão, data mais nova vence o schema', () => {
  winsEitherSide(
    copy({ revision: 2, updatedAt: '2026-12-02', schema: 4 }),
    copy({ revision: 2, updatedAt: '2026-12-01', schema: 5 }));
});

test('chooseStored: schema e depois quantidade desempatam', () => {
  winsEitherSide(copy({ schema: 5, tx: 1 }), copy({ schema: 4, tx: 9 }));
  winsEitherSide(copy({ tx: 2 }), copy({ tx: 1 }));
  winsEitherSide(copy({ tx: 1 }), copy({ tx: 0 }));
});

test('chooseStored: empate total fica com o IndexedDB', () => {
  const db = copy(), local = copy();
  assert.equal(chooseStored(db, local), db);
});

test('choosePrimary: sem IndexedDB, usa só a cópia local', () => {
  const local = copy();
  assert.equal(choosePrimary(copy({ revision: 9 }), local, false).chosen, local);
  assert.equal(choosePrimary(copy(), null, false).chosen, null);
});

test('choosePrimary: recupera pela cópia local se o IndexedDB estiver vazio', () => {
  const local = copy({ storagePrimary: 'indexeddb' });
  const pick = choosePrimary(null, local, true);
  assert.equal(pick.chosen, local);
  assert.equal(pick.migrated, true);
});

test('choosePrimary: cache local nunca vence o IndexedDB', () => {
  const db = copy({ revision: 1, storagePrimary: 'indexeddb' });
  const cache = copy({ revision: 8, storagePrimary: 'indexeddb', tx: 9 });
  assert.equal(choosePrimary(db, cache, true).chosen, db);
});

test('choosePrimary: dados gravados no fallback voltam se forem mais novos', () => {
  const db = copy({ revision: 2, storagePrimary: 'indexeddb' });
  const newer = copy({ revision: 3, storagePrimary: 'localstorage' });
  const same = copy({ revision: 2, storagePrimary: 'localstorage' });
  assert.equal(choosePrimary(db, newer, true).chosen, newer);
  assert.equal(choosePrimary(db, same, true).chosen, db);
});

test('choosePrimary: cópias antigas, sem marcação, seguem chooseStored', () => {
  const db = copy({ revision: 1 }), local = copy({ revision: 2 });
  const pick = choosePrimary(db, local, true);
  assert.equal(pick.chosen, local);
  assert.equal(pick.source, 'localstorage');
  assert.equal(pick.migrated, true);
});
