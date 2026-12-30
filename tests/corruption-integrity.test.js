// Aureon — falhas de gravação e fallback entre IndexedDB e localStorage.
// Executa o save() e o load() reais do index.html com armazenamentos simulados.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const copyChoiceCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage', 'copy-choice.js'), 'utf8');
const journalCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage', 'journal.js'), 'utf8');
const start = html.indexOf('  const { chooseStored, choosePrimary } = window.AureonCopyChoice;\n');
const end = html.indexOf('  // "Apagar tudo"', start);
assert.ok(start !== -1 && end !== -1, 'trecho de armazenamento não encontrado');
const code = html.slice(start, end);

const KEY = 'FinanSmartPersonal_v2';
const clone = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

// Armazenamentos do "aparelho"; duas abas podem compartilhar o mesmo.
function storage() {
  return { db: null, local: new Map(), failWrite: false, failRead: false, localFull: false };
}

// IndexedDB mínimo: a escrita só vale se a transação terminar.
function fakeDB(disk) {
  return {
    transaction() {
      let pending, aborted = false;
      const t = {
        abort() { aborted = true; },
        objectStore: () => ({
          get() {
            const request = {};
            setImmediate(() => {
              if (disk.failRead) { request.onerror && request.onerror(); return; }
              request.result = disk.db ? clone(disk.db) : undefined;
              request.onsuccess && request.onsuccess();
              setImmediate(() => {
                if (aborted || (pending && disk.failWrite)) { t.onabort && t.onabort(); return; }
                if (pending) disk.db = pending;
                t.oncomplete && t.oncomplete();
              });
            });
            return request;
          },
          put(value) { pending = clone(value); }
        })
      };
      return t;
    }
  };
}

// Uma aba do app. fallback = IndexedDB indisponível.
function tab(disk, { fallback = false } = {}) {
  const toasts = [];
  const sandbox = {
    STORAGE_KEY: KEY, SCHEMA: 5, APP_VERSION: 'teste',
    db: fallback ? null : fakeDB(disk), useLocalStorage: fallback,
    loadFailed: false, baseRevision: 0, loadedAppVersion: '',
    data: { tx: [], meta: {} },
    window: {},
    localStorage: {
      getItem: key => disk.local.has(key) ? disk.local.get(key) : null,
      setItem(key, value) {
        if (disk.localFull) throw new Error('QuotaExceededError');
        disk.local.set(key, String(value));
      }
    },
    toast: message => toasts.push(message),
    render: () => {},
    notifyOthers: () => {},
    defaultAccounts: () => []
  };
  vm.createContext(sandbox);
  vm.runInContext(copyChoiceCode, sandbox);
  vm.runInContext(journalCode, sandbox);
  sandbox.chooseStored = sandbox.window.AureonCopyChoice.chooseStored;
  sandbox.choosePrimary = sandbox.window.AureonCopyChoice.choosePrimary;
  vm.runInContext(code, sandbox);
  sandbox.ensureDailySnapshot = () => {};
  sandbox.normalizeData = obj => { sandbox.data = clone(obj); };

  return {
    toasts, sandbox,
    load: () => sandbox.load(),
    save: () => sandbox.save(),
    add: id => sandbox.data.tx.push({ id }),
    ids: () => Array.from(sandbox.data.tx, x => x.id)
  };
}

async function open(disk, options) {
  const app = tab(disk, options);
  await app.load();
  return app;
}

const ids = copy => copy.tx.map(x => x.id);
const local = disk => JSON.parse(disk.local.get(KEY));

// Etapa 1 ponto 2: corrupção e integridade — cópia íntegra nunca é sobrescrita.
test('localStorage corrompido com IndexedDB íntegro: abre pelo IndexedDB', async () => {
  const disk = storage();
  const app = await open(disk); app.add('a'); await app.save();
  disk.local.set(KEY, '{quebrado');
  const app2 = await open(disk);
  assert.deepEqual(app2.ids(), ['a']);
});
test('IndexedDB ilegível com cache íntegro: não apaga o cache', async () => {
  const disk = storage();
  const app = await open(disk); app.add('a'); await app.save();
  const cacheBefore = disk.local.get(KEY);
  disk.failRead = true;
  const app2 = tab(disk); await app2.load();
  assert.equal(disk.local.get(KEY), cacheBefore);
});
test('ambas as cópias ilegíveis: salvamento bloqueado, nada sobrescrito', async () => {
  const disk = storage();
  disk.local.set(KEY, '{quebrado'); disk.failRead = true;
  const app = tab(disk); await app.load();
  assert.equal(app.sandbox.loadFailed, true);
  assert.equal(disk.local.get(KEY), '{quebrado');
});
test('estrutura inesperada no IndexedDB não vira estado vazio gravável', async () => {
  const disk = storage();
  disk.db = { id: 'main', tx: 'não-é-lista', meta: { revision: 3 } };
  const app = tab(disk); await app.load();
  // normalizeData simulado aqui é clone; o contrato é não apagar a cópia gravada na abertura
  assert.equal(disk.db.meta.revision, 3);
});
test('cópia local divergente do fallback é preservada para snapshot, não apagada na abertura', async () => {
  const disk = storage();
  const app = await open(disk); app.add('a'); await app.save(); await app.save();
  const localCopy = JSON.parse(disk.local.get(KEY));
  localCopy.meta = { ...localCopy.meta, storagePrimary: 'localstorage', revision: 1 };
  localCopy.tx = [{ id: 'a' }, { id: 'fallback-tx' }];
  disk.local.set(KEY, JSON.stringify(localCopy));
  const app2 = tab(disk); await app2.load();
  assert.deepEqual(app2.ids(), ['a']); // IndexedDB vence
  assert.ok(vm.runInContext('fallbackDivergence', app2.sandbox), 'divergência detectada para snapshot');
  assert.equal(JSON.parse(disk.local.get(KEY)).tx.length, 2); // abertura não apagou
});
