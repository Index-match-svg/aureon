// Aureon — diário de operações destrutivas e desfazer (Etapa 2).
// Executa journalBefore(), undoJournal(), persistJournal() e refreshTrustLists() reais do index.html.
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
const JOURNAL_KEY = KEY + '_journal';
const clone = value => JSON.parse(JSON.stringify(value));

// Armazenamentos simulados do "aparelho".
function storage() {
  return {
    records: new Map(),
    local: new Map(),
    failJournalWrite: false,
    failJournalRead: false,
    journalMaxBytes: Infinity
  };
}

// IndexedDB mínimo com suporte a múltiplos registros (main, journal, snapshot:*) por id.
function fakeDB(disk) {
  return {
    transaction() {
      const pending = [];
      let aborted = false;
      let fired = false;

      const finish = () => {
        if (fired) return;
        fired = true;
        setImmediate(() => {
          const writesJournal = pending.some(op => op.type === 'put' && op.value && op.value.id === 'journal');
          if (aborted || (writesJournal && disk.failJournalWrite)) {
            t.onabort && t.onabort();
            return;
          }
          for (const op of pending) {
            if (op.type === 'put') disk.records.set(op.value.id, clone(op.value));
            if (op.type === 'delete') disk.records.delete(op.key);
          }
          t.oncomplete && t.oncomplete();
        });
      };

      const t = {
        abort() { aborted = true; },
        objectStore: () => ({
          get(key) {
            const request = {};
            setImmediate(() => {
              const found = disk.records.get(key);
              request.result = found ? clone(found) : undefined;
              request.onsuccess && request.onsuccess();
              finish();
            });
            return request;
          },
          getAll() {
            const request = {};
            setImmediate(() => {
              if (disk.failJournalRead) {
                request.error = new Error('Falha ao ler diário');
                request.onerror && request.onerror();
                return;
              }
              request.result = Array.from(disk.records.values(), clone);
              request.onsuccess && request.onsuccess();
              finish();
            });
            return request;
          },
          put(value) {
            pending.push({ type: 'put', value: clone(value) });
            const request = {};
            setImmediate(() => {
              request.result = value.id;
              request.onsuccess && request.onsuccess();
              finish();
            });
            return request;
          },
          delete(key) {
            pending.push({ type: 'delete', key });
            const request = {};
            setImmediate(() => {
              request.onsuccess && request.onsuccess();
              finish();
            });
            return request;
          }
        })
      };
      return t;
    }
  };
}

// Uma aba do app. fallback = IndexedDB indisponível.
function tab(disk, { fallback = false } = {}) {
  const toasts = [];
  const confirms = [];
  let seq = 0;

  const sandbox = {
    STORAGE_KEY: KEY,
    SCHEMA: 5,
    APP_VERSION: 'teste',
    db: fallback ? null : fakeDB(disk),
    useLocalStorage: fallback,
    loadFailed: false,
    baseRevision: 0,
    loadedAppVersion: '',
    data: { tx: [], meta: {} },
    window: {},
    uid: () => `id-${++seq}`,
    cloneData: value => clone(value),
    localStorage: {
      getItem: key => disk.local.has(key) ? disk.local.get(key) : null,
      setItem(key, value) {
        const text = String(value);
        if (key === JOURNAL_KEY && text.length > disk.journalMaxBytes) {
          throw new Error('QuotaExceededError');
        }
        disk.local.set(key, text);
      }
    },
    toast: (message, type) => toasts.push({ message, type }),
    confirmAction: (title, message, onConfirm) => confirms.push({ title, message, onConfirm }),
    render: () => {},
    renderDataTrust: () => {},
    $: () => null,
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
    toasts,
    confirms,
    sandbox,
    load: () => sandbox.load(),
    save: () => sandbox.save(),
    journalBefore: label => sandbox.journalBefore(label),
    undoJournal: (id, confirmFirst) => sandbox.undoJournal(id, confirmFirst),
    refreshTrustLists: () => sandbox.refreshTrustLists(),
    journal: () => vm.runInContext('journalList', sandbox),
    add: id => sandbox.data.tx.push({ id }),
    ids: () => Array.from(sandbox.data.tx, x => x.id)
  };
}

async function open(disk, options) {
  const app = tab(disk, options);
  await app.load();
  return app;
}

const ids = copy => Array.from(copy.tx, x => x.id);

test('journalBefore registra um clone isolado do estado anterior no topo do diário', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();

  const entry = await app.journalBefore('Excluir lançamento');
  app.add('b');

  assert.equal(app.journal().length, 1);
  assert.equal(app.journal()[0].id, entry.id);
  assert.equal(entry.label, 'Excluir lançamento');
  assert.equal(entry.revision, 1);
  assert.ok(entry.at);
  assert.deepStrictEqual(ids(entry.before), ['a'], 'mutações posteriores não alteram o retrato salvo');
});

test('diário mantém no máximo 10 operações, descartando as mais antigas', async () => {
  const disk = storage();
  const app = await open(disk);

  for (let i = 1; i <= 12; i++) {
    app.add(`t${i}`);
    await app.journalBefore(`Op ${i}`);
  }

  const labels = Array.from(app.journal(), entry => entry.label);
  assert.equal(labels.length, 10);
  assert.deepStrictEqual(labels, [
    'Op 12', 'Op 11', 'Op 10', 'Op 9', 'Op 8',
    'Op 7', 'Op 6', 'Op 5', 'Op 4', 'Op 3'
  ]);
});

test('undoJournal restaura os dados anteriores, salva e permite desfazer o próprio desfazer', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();

  const entry = await app.journalBefore('Adicionar b');
  app.add('b');
  await app.save();

  await app.undoJournal(entry.id, false);
  assert.deepStrictEqual(app.ids(), ['a']);
  assert.deepStrictEqual(ids(disk.records.get('main')), ['a']);
  assert.equal(app.journal().length, 1);
  assert.equal(app.journal()[0].label, 'Antes de desfazer: Adicionar b');

  await app.undoJournal(app.journal()[0].id, false);
  assert.deepStrictEqual(app.ids(), ['a', 'b']);
  assert.deepStrictEqual(ids(disk.records.get('main')), ['a', 'b']);
});

test('undoJournal sem id desfaz a operação mais recente e lista vazia avisa sem alterar dados', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();

  await app.undoJournal(undefined, false);
  assert.deepStrictEqual(app.ids(), ['a']);
  assert.ok(app.toasts.some(t => t.message === 'Nada para desfazer.'));

  await app.journalBefore('Op 1');
  app.add('b');
  await app.save();
  await app.journalBefore('Op 2');
  app.add('c');
  await app.save();

  await app.undoJournal(undefined, false);
  assert.deepStrictEqual(app.ids(), ['a', 'b']);
});

test('undoJournal com confirmFirst pede confirmação antes de restaurar', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();

  const entry = await app.journalBefore('Adicionar b');
  app.add('b');
  await app.save();

  await app.undoJournal(entry.id, true);
  assert.equal(app.confirms.length, 1);
  assert.deepStrictEqual(app.ids(), ['a', 'b'], 'não altera antes da confirmação');

  await app.confirms[0].onConfirm();
  assert.deepStrictEqual(app.ids(), ['a']);
});

test('diário e dados principais permanecem após recarregar no IndexedDB', async () => {
  const disk = storage();
  const first = await open(disk);
  first.add('a');
  await first.save();
  await first.journalBefore('Excluir lançamento');
  first.sandbox.data.tx = [];
  await first.save();

  const reloaded = await open(disk);
  await reloaded.refreshTrustLists();

  assert.deepStrictEqual(reloaded.ids(), []);
  assert.equal(reloaded.journal().length, 1);
  assert.equal(reloaded.journal()[0].label, 'Excluir lançamento');
  assert.deepStrictEqual(ids(reloaded.journal()[0].before), ['a']);
  assert.equal(disk.records.get('main').journal, undefined, 'diário fica fora dos dados principais');
});

test('diário e dados principais permanecem após recarregar no fallback localStorage', async () => {
  const disk = storage();
  const first = await open(disk, { fallback: true });
  first.add('a');
  await first.save();
  await first.journalBefore('Excluir lançamento');
  first.sandbox.data.tx = [];
  await first.save();

  const reloaded = await open(disk, { fallback: true });
  await reloaded.refreshTrustLists();

  assert.deepStrictEqual(reloaded.ids(), []);
  assert.equal(reloaded.journal().length, 1);
  assert.equal(reloaded.journal()[0].label, 'Excluir lançamento');
  assert.deepStrictEqual(ids(reloaded.journal()[0].before), ['a']);
  assert.equal(JSON.parse(disk.local.get(KEY)).journal, undefined, 'diário fica fora da chave principal');
});

test('falha ao gravar o diário no IndexedDB avisa o usuário sem corromper os dados principais', async () => {
  const disk = storage();
  const app = await open(disk);
  app.add('a');
  await app.save();

  disk.failJournalWrite = true;
  await app.journalBefore('Operação sem diário');

  assert.deepStrictEqual(app.ids(), ['a']);
  assert.deepStrictEqual(ids(disk.records.get('main')), ['a']);
  assert.equal(disk.records.get('journal'), undefined);
  assert.ok(app.toasts.some(t => t.type === 'warn' && /diário/i.test(t.message)));
});

test('fallback localStorage descarta entradas antigas do diário quando falta espaço', async () => {
  const disk = storage();
  const app = await open(disk, { fallback: true });

  await app.journalBefore('Op 1');
  await app.journalBefore('Op 2');
  const fullSize = disk.local.get(JOURNAL_KEY).length;

  disk.journalMaxBytes = fullSize + 40;
  await app.journalBefore('Op 3');

  const saved = JSON.parse(disk.local.get(JOURNAL_KEY));
  assert.ok(saved.length < 3, 'descarta as mais antigas para caber');
  assert.equal(saved[0].label, 'Op 3');
  assert.equal(disk.local.get(KEY), undefined, 'não altera os dados principais');
});

test('falha total ao gravar o diário no fallback avisa sem corromper os dados principais', async () => {
  const disk = storage();
  const app = await open(disk, { fallback: true });
  app.add('a');
  await app.save();
  const mainBefore = disk.local.get(KEY);

  disk.journalMaxBytes = 10;
  await app.journalBefore('Op impossível');

  assert.equal(disk.local.get(KEY), mainBefore);
  assert.deepStrictEqual(app.ids(), ['a']);
  assert.ok(app.toasts.some(t => t.type === 'warn' && /diário/i.test(t.message)));
});