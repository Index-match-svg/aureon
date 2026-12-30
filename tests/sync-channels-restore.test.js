// Aureon — sincronização entre abas, sincronização por arquivo e conflitos por revisão.
// Executa BroadcastChannel/notifyOthers, syncConflict(), syncConflictMessage(),
// exportSyncFile() e restoreFile.onchange reais do index.html com stubs mínimos.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const copyChoiceCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage', 'copy-choice.js'), 'utf8');
const journalCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'storage', 'journal.js'), 'utf8');

function sliceBetween(startMarker, endMarker, label, fromIndex = 0) {
  const start = html.indexOf(startMarker, fromIndex);
  assert.ok(start !== -1, `início não encontrado: ${label}`);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.ok(end !== -1, `fim não encontrado: ${label}`);
  return html.slice(start, end);
}

// Bloco 1: BroadcastChannel('aureon-sync') + notifyOthers + onmessage
const syncStart = html.indexOf('  /* ===== Sincronização entre abas ===== */');
assert.ok(syncStart !== -1, 'bloco de sincronização entre abas não encontrado');
const syncToastPos = html.indexOf('Dados atualizados a partir de outra aba.', syncStart);
assert.ok(syncToastPos !== -1, 'handler channel.onmessage não encontrado');
const syncEnd = html.indexOf('\n  }', syncToastPos);
assert.ok(syncEnd !== -1, 'fechamento de channel.onmessage não encontrado');
const syncCode = html.slice(syncStart, syncEnd + 4);

// Bloco 2: integridade, persistência, save()/load() e diário (mesmo recorte de storage-failures.test.js)
const storageCode = sliceBetween(
  '  const { chooseStored, choosePrimary } = window.AureonCopyChoice;\n',
  '  // "Apagar tudo"',
  'armazenamento'
);

// Bloco 3: syncConflict, syncConflictMessage e window.exportSyncFile
const fileSyncCode = sliceBetween(
  '  function syncConflict(current, incoming)',
  '  function renderAbout()',
  'sincronização por arquivo'
);

// Bloco 4: handler de restauração com aviso de conflito
const restoreStart = html.indexOf("  $('restoreFile').onchange = async e => {");
assert.ok(restoreStart !== -1, 'handler restoreFile.onchange não encontrado');
const restoreEnd = html.indexOf('\n  };', restoreStart);
assert.ok(restoreEnd !== -1, 'fechamento de restoreFile.onchange não encontrado');
const restoreCode = html.slice(restoreStart, restoreEnd + 5);

const KEY = 'FinanSmartPersonal_v2';
const clone = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setTimeout(resolve, 15));

function emptyData() {
  return {
    tx: [],
    goals: [],
    cards: [],
    purchases: [],
    recurring: [],
    templates: [],
    accounts: [],
    budgets: {},
    budgetRollover: {},
    meta: {}
  };
}

// Barramento BroadcastChannel simulado: entrega apenas para as OUTRAS abas.
function createBus() {
  const peers = new Map();
  return {
    createChannel(name) {
      if (!peers.has(name)) peers.set(name, new Set());
      const group = peers.get(name);
      const ch = {
        onmessage: null,
        postMessage(data) {
          const payload = clone(data);
          for (const other of group) {
            if (other !== ch && typeof other.onmessage === 'function') {
              setImmediate(() => other.onmessage({ data: payload }));
            }
          }
        },
        close() { group.delete(ch); }
      };
      group.add(ch);
      return ch;
    }
  };
}

function storage() {
  return { records: new Map(), local: new Map(), failWrite: false };
}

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
          const writesMain = pending.some(op => op.type === 'put' && op.value && op.value.id === 'main');
          if (aborted || (writesMain && disk.failWrite)) {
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

function tab(disk, bus, { fallback = false } = {}) {
  const toasts = [];
  const confirms = [];
  const downloads = [];
  const elements = new Map();
  let seq = 0;

  const getEl = id => {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', onchange: null });
    return elements.get(id);
  };

  function FakeBroadcastChannel(name) {
    return bus.createChannel(name);
  }

  const sandbox = {
    STORAGE_KEY: KEY,
    SCHEMA: 5,
    APP_VERSION: 'teste',
    BroadcastChannel: FakeBroadcastChannel,
    db: fallback ? null : fakeDB(disk),
    useLocalStorage: fallback,
    loadFailed: false,
    baseRevision: 0,
    loadedAppVersion: '',
    data: emptyData(),
    window: {},
    uid: () => `id-${++seq}`,
    cloneData: value => clone(value),
    $: getEl,
    download: (filename, content, mime) => downloads.push({ filename, content, mime }),
    decryptBackup: async () => { throw new Error('não usado neste teste'); },
    validateBackup: d => (d && Array.isArray(d.tx) ? [] : ['Dados inválidos']),
    localStorage: {
      getItem: key => disk.local.has(key) ? disk.local.get(key) : null,
      setItem: (key, value) => disk.local.set(key, String(value))
    },
    toast: (message, type) => toasts.push({ message, type }),
    confirmAction: (title, message, onConfirm) => confirms.push({ title, message, onConfirm }),
    render: () => {},
    renderDataTrust: () => {},
    esc: v => String(v == null ? '' : v),
    defaultAccounts: () => []
  };

  vm.createContext(sandbox);
  vm.runInContext(copyChoiceCode, sandbox);
  vm.runInContext(journalCode, sandbox);
  sandbox.chooseStored = sandbox.window.AureonCopyChoice.chooseStored;
  sandbox.choosePrimary = sandbox.window.AureonCopyChoice.choosePrimary;
  vm.runInContext(storageCode, sandbox);
  vm.runInContext(syncCode, sandbox);
  vm.runInContext(fileSyncCode, sandbox);
  vm.runInContext(restoreCode, sandbox);

  sandbox.ensureDailySnapshot = () => {};
  sandbox.normalizeData = obj => {
    sandbox.data = { ...emptyData(), ...clone(obj) };
  };

  return {
    toasts,
    confirms,
    downloads,
    elements,
    sandbox,
    load: () => sandbox.load(),
    save: () => sandbox.save(),
    notifyOthers: type => sandbox.notifyOthers(type),
    syncConflict: (cur, inc) => sandbox.syncConflict(cur, inc),
    syncConflictMessage: c => sandbox.syncConflictMessage(c),
    exportSyncFile: () => sandbox.window.exportSyncFile(),
    restoreFile: content => {
      const event = {
        target: {
          files: [{ text: async () => content }],
          value: 'arquivo.json'
        }
      };
      return getEl('restoreFile').onchange(event);
    },
    journal: () => vm.runInContext('journalList', sandbox),
    add: (id, amount = 10) => sandbox.data.tx.push({ id, amount }),
    ids: () => Array.from(sandbox.data.tx, x => x.id)
  };
}

async function open(disk, bus, options) {
  const app = tab(disk, bus, options);
  await app.load();
  return app;
}

test('BroadcastChannel: notifyOthers("saved") recarrega outra instância desatualizada', async () => {
  const disk = storage();
  const bus = createBus();
  const one = await open(disk, bus);
  const two = await open(disk, bus);

  one.add('a');
  await one.save();
  await tick();

  assert.deepStrictEqual(two.ids(), ['a']);
  assert.ok(two.toasts.some(t => /outra aba/i.test(t.message)));
});

test('BroadcastChannel: ignora "saved" com revisão igual ou menor e tipos inválidos', async () => {
  const disk = storage();
  const bus = createBus();
  const one = await open(disk, bus);
  const two = await open(disk, bus);

  let loadCalls = 0;
  const origLoad = two.sandbox.load;
  two.sandbox.load = (...args) => { loadCalls++; return origLoad(...args); };

  one.add('a');
  await one.save();
  await tick();
  assert.equal(loadCalls, 1);

  const ch = bus.createChannel('aureon-sync');
  ch.postMessage({ type: 'saved', revision: 1 });
  ch.postMessage({ type: 'saved', revision: 0 });
  ch.postMessage({ type: 'desconhecido', revision: 99 });
  ch.postMessage(null);
  await tick();

  assert.equal(loadCalls, 1, 'não deve recarregar para revisões antigas ou tipos inválidos');
});

test('BroadcastChannel: mensagem "cleared" recarrega e avisa outra instância', async () => {
  const disk = storage();
  const bus = createBus();
  const one = await open(disk, bus);
  const two = await open(disk, bus);

  one.add('a');
  await one.save();
  await tick();
  assert.deepStrictEqual(two.ids(), ['a']);

  disk.records.delete('main');
  disk.local.delete(KEY);
  one.sandbox.baseRevision = 0;
  one.notifyOthers('cleared');
  await tick();

  assert.deepStrictEqual(two.ids(), []);
  assert.ok(two.toasts.some(t => /outra aba/i.test(t.message)));
});

test('syncConflict e syncConflictMessage detectam arquivo mais novo', async () => {
  const app = await open(storage(), createBus());
  const cur = { ...emptyData(), tx: [{ id: 'a' }], meta: { revision: 2, updatedAt: '2026-12-28T10:00:00Z' } };
  const inc = { ...emptyData(), tx: [{ id: 'a' }, { id: 'b' }], meta: { revision: 3, updatedAt: '2026-12-28T11:00:00Z' } };

  const c = app.syncConflict(cur, inc);
  assert.equal(c.kind, 'newer');
  assert.equal(c.curRev, 2);
  assert.equal(c.inRev, 3);
  assert.match(app.syncConflictMessage(c), /mais novo/i);
});

test('syncConflict e syncConflictMessage detectam arquivo mais antigo', async () => {
  const app = await open(storage(), createBus());
  const cur = { ...emptyData(), tx: [{ id: 'a' }], meta: { revision: 4 } };
  const inc = { ...emptyData(), tx: [], meta: { revision: 2 } };

  const c = app.syncConflict(cur, inc);
  assert.equal(c.kind, 'older');
  assert.match(app.syncConflictMessage(c), /mais antigo/i);
  assert.match(app.syncConflictMessage(c), /diário/i);
});

test('syncConflict e syncConflictMessage detectam mesma revisão e mesmo conteúdo', async () => {
  const app = await open(storage(), createBus());
  const cur = { ...emptyData(), tx: [{ id: 'a', amount: 50 }], meta: { revision: 3 } };
  const inc = { ...emptyData(), tx: [{ id: 'a', amount: 50 }], meta: { revision: 3 } };

  const c = app.syncConflict(cur, inc);
  assert.equal(c.kind, 'same');
  assert.match(app.syncConflictMessage(c), /mesmo conteúdo/i);
});

test('syncConflict e syncConflictMessage detectam conflito (mesma revisão, conteúdo diferente)', async () => {
  const app = await open(storage(), createBus());
  const cur = { ...emptyData(), tx: [{ id: 'a', amount: 50 }], meta: { revision: 3 } };
  const inc = { ...emptyData(), tx: [{ id: 'b', amount: 90 }], meta: { revision: 3 } };

  const c = app.syncConflict(cur, inc);
  assert.equal(c.kind, 'conflict');
  assert.match(app.syncConflictMessage(c), /CONFLITO DE SINCRONIZAÇÃO/i);
  assert.match(app.syncConflictMessage(c), /diário/i);
});

test('exportSyncFile salva, incrementa revisão e gera JSON com aureonSync: 1', async () => {
  const disk = storage();
  const app = await open(disk, createBus());
  app.add('a');
  await app.exportSyncFile();

  assert.equal(app.downloads.length, 1);
  const file = app.downloads[0];
  assert.equal(file.filename, 'aureon-sync-rev1.json');
  assert.equal(file.mime, 'application/json');

  const payload = JSON.parse(file.content);
  assert.equal(payload.version, 5);
  assert.equal(payload.aureonSync, 1);
  assert.equal(payload.revision, 1);
  assert.deepStrictEqual(payload.data.tx.map(x => x.id), ['a']);
  assert.ok(app.elements.get('syncStatus').textContent.includes('revisão 1'));
});

test('exportSyncFile exporta snapshot íntegro mesmo quando save() falha', async () => {
  const disk = storage();
  const app = await open(disk, createBus());
  app.add('a');
  await app.save();

  disk.failWrite = true;
  app.add('b');
  await app.exportSyncFile();
  await tick();

  assert.equal(app.downloads.length, 1);
  const payload = JSON.parse(app.downloads[0].content);
  assert.equal(payload.aureonSync, 1);
  assert.deepStrictEqual(payload.data.tx.map(x => x.id), ['a', 'b'], 'mantém o snapshot em memória');
  assert.deepStrictEqual(disk.records.get('main').tx.map(x => x.id), ['a'], 'não corrompe o IndexedDB');
});

test('restoreFile exige confirmação com aviso de conflito e grava diário antes de substituir', async () => {
  const disk = storage();
  const app = await open(disk, createBus());
  app.add('local-tx');
  await app.save();

  const incoming = {
    version: 5,
    aureonSync: 1,
    revision: 1,
    data: { ...emptyData(), tx: [{ id: 'remoto-tx', amount: 20 }], meta: { revision: 1 } }
  };

  await app.restoreFile(JSON.stringify(incoming));
  assert.equal(app.confirms.length, 1);
  assert.match(app.confirms[0].message, /CONFLITO DE SINCRONIZAÇÃO/i);
  assert.deepStrictEqual(app.ids(), ['local-tx'], 'nada é substituído sem confirmação');

  await app.confirms[0].onConfirm();
  assert.deepStrictEqual(app.ids(), ['remoto-tx']);
  assert.equal(app.journal().length, 1);
  assert.match(app.journal()[0].label, /Restaurar backup/i);
  assert.deepStrictEqual(Array.from(app.journal()[0].before.tx, x => x.id), ['local-tx']);
});

test('restoreFile avisa sobre arquivo mais antigo sem sobrescrever antes da confirmação', async () => {
  const disk = storage();
  const app = await open(disk, createBus());
  app.add('a');
  await app.save();
  app.add('b');
  await app.save();

  const older = {
    version: 5,
    aureonSync: 1,
    revision: 1,
    data: { ...emptyData(), tx: [{ id: 'a' }], meta: { revision: 1 } }
  };

  await app.restoreFile(JSON.stringify(older));
  assert.equal(app.confirms.length, 1);
  assert.match(app.confirms[0].message, /mais antigo/i);
  assert.deepStrictEqual(app.ids(), ['a', 'b']);
});

test('restoreFile rejeita versão maior que schema 5 e backup inválido sem abrir confirmação', async () => {
  const disk = storage();
  const app = await open(disk, createBus());
  app.add('a');
  await app.save();

  await app.restoreFile(JSON.stringify({ version: 6, data: emptyData() }));
  assert.equal(app.confirms.length, 0);
  assert.ok(app.toasts.some(t => /inválido ou incompatível/i.test(t.message)));

  await app.restoreFile(JSON.stringify({ version: 5, data: { tx: 'nao-e-array' } }));
  assert.equal(app.confirms.length, 0);
  assert.ok(app.toasts.some(t => /Backup rejeitado/i.test(t.message)));
  assert.deepStrictEqual(app.ids(), ['a']);
});