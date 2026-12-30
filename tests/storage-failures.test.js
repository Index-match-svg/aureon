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

test('gravação normal: IndexedDB é a fonte e o localStorage é o cache', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();
  assert.deepStrictEqual(ids(disk.db), ['a']);
  assert.equal(disk.db.meta.revision, 1);
  assert.equal(local(disk).meta.cacheRevision, 1);
});

test('salvamentos seguidos entram em fila, sem conflito', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  const first = app.save();
  app.add('b');
  await Promise.all([first, app.save()]);
  assert.deepStrictEqual(ids(disk.db), ['a', 'b']);
  assert.equal(disk.db.meta.revision, 2);
});

test('aba desatualizada não sobrescreve a mais nova', async () => {
  const disk = storage();
  const one = await open(disk), two = await open(disk);
  one.add('a');
  await one.save();
  two.add('b');
  await assert.rejects(two.save(), { code: 'AUREON_CONFLICT' });
  await tick();
  assert.deepStrictEqual(ids(disk.db), ['a']);
  assert.deepStrictEqual(two.ids(), ['a'], 'a aba recarrega os dados atuais');
});

test('falha no IndexedDB preserva os dados e o cache anteriores', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();
  const cacheBefore = disk.local.get(KEY);

  disk.failWrite = true;
  app.add('b');
  await assert.rejects(app.save());
  await tick();
  assert.deepStrictEqual(ids(disk.db), ['a']);
  assert.equal(disk.local.get(KEY), cacheBefore);
  assert.ok(app.toasts.length > 0, 'o usuário é avisado');

  disk.failWrite = false;
  app.add('c');
  await app.save();
  assert.deepStrictEqual(ids(disk.db), ['a', 'c']);
});

test('cache local cheio não impede a gravação no IndexedDB', async () => {
  const disk = storage();
  const app = await open(disk);
  disk.localFull = true;
  app.add('a');
  await app.save();
  assert.deepStrictEqual(ids(disk.db), ['a']);
  assert.ok(app.toasts.length > 0);
});

test('sem IndexedDB grava no localStorage, e os dados voltam depois', async () => {
  const disk = storage();
  const first = await open(disk);
  first.add('a');
  await first.save();

  const offline = await open(disk, { fallback: true });
  offline.add('b');
  await offline.save();
  assert.equal(local(disk).meta.storagePrimary, 'localstorage');

  const back = await open(disk);
  assert.deepStrictEqual(back.ids(), ['a', 'b']);
});

test('fallback com armazenamento cheio falha e mantém a cópia anterior', async () => {
  const disk = storage();
  const app = await open(disk, { fallback: true });
  app.add('a');
  await app.save();
  const before = disk.local.get(KEY);

  disk.localFull = true;
  app.add('b');
  await assert.rejects(app.save());
  assert.equal(disk.local.get(KEY), before);
  assert.ok(app.toasts.length > 0);
});

test('fallback também recusa a aba desatualizada', async () => {
  const disk = storage();
  const one = await open(disk, { fallback: true }), two = await open(disk, { fallback: true });
  one.add('a');
  await one.save();
  two.add('b');
  await assert.rejects(two.save());
  assert.deepStrictEqual(ids(local(disk)), ['a']);
});

test('dados ilegíveis bloqueiam o salvamento', async () => {
  const corrupt = storage();
  corrupt.local.set(KEY, '{incompleto');
  const unreadable = storage();
  unreadable.failRead = true;

  for (const disk of [corrupt, unreadable]) {
    const app = await open(disk);
    await assert.rejects(app.save(), /load-failed/);
    assert.equal(disk.db, null);
  }
  assert.equal(corrupt.local.get(KEY), '{incompleto');
});
