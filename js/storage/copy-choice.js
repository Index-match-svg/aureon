/* Aureon — escolha entre cópias locais de armazenamento.
 * Mantém exatamente os critérios usados pelo index.html antes da extração.
 */
(function (root) {
  'use strict';

  // Escolhe a cópia mais recente. Revisão e timestamp representam recência dos
  // dados; schema só desempata quando ambas as cópias representam a mesma revisão.
  // Isso evita que um backup antigo com schema maior sobrescreva dados mais novos.
  function chooseStored(fromDB, fromLocal) {
    if (!fromDB) return fromLocal || null;
    if (!fromLocal) return fromDB;
    const rev = o => Number(o && o.meta && o.meta.revision) || 0;
    if (rev(fromLocal) !== rev(fromDB)) return rev(fromLocal) > rev(fromDB) ? fromLocal : fromDB;
    const stamp = o => (o && o.meta && o.meta.updatedAt) || '';
    if (stamp(fromLocal) !== stamp(fromDB)) return stamp(fromLocal) > stamp(fromDB) ? fromLocal : fromDB;
    const schema = o => Number(o && o.schema) || 0;
    if (schema(fromLocal) !== schema(fromDB)) return schema(fromLocal) > schema(fromDB) ? fromLocal : fromDB;
    const count = o => ['tx', 'goals', 'cards', 'purchases', 'recurring'].reduce((a, k) => a + (Array.isArray(o[k]) ? o[k].length : 0), 0);
    if (count(fromLocal) === 0 && count(fromDB) > 0) return fromDB;
    if (count(fromDB) === 0 && count(fromLocal) > 0) return fromLocal;
    return count(fromLocal) > count(fromDB) ? fromLocal : fromDB;
  }

  // Escolha da fonte primária. Cache carimbado nunca vence o IndexedDB;
  // cópia legada (espelho pré-v13.1) e cópia primária de fallback (gravada
  // enquanto o IndexedDB estava fora) ainda podem vencer uma única vez,
  // na migração, para nenhum dado recente se perder.
  function choosePrimary(fromDB, fromLocal, dbAvailable) {
    const rev = o => Number(o && o.meta && o.meta.revision) || 0;
    if (!dbAvailable) return { chosen: fromLocal || null, source: fromLocal ? 'localstorage' : 'none', migrated: false };
    if (!fromDB && !fromLocal) return { chosen: null, source: 'none', migrated: false };
    if (!fromDB) return { chosen: fromLocal, source: 'localstorage', migrated: true };
    if (!fromLocal) return { chosen: fromDB, source: 'indexeddb', migrated: false };
    const localPrimary = fromLocal.meta && fromLocal.meta.storagePrimary;
    if (localPrimary === 'localstorage' && rev(fromLocal) > rev(fromDB)) {
      return { chosen: fromLocal, source: 'localstorage', migrated: true };
    }
    const dbPrimary = fromDB.meta && fromDB.meta.storagePrimary;
    if (dbPrimary === 'indexeddb' || localPrimary === 'indexeddb') {
      return { chosen: fromDB, source: 'indexeddb', migrated: false };
    }
    const legacy = chooseStored(fromDB, fromLocal);
    return { chosen: legacy, source: legacy === fromLocal ? 'localstorage' : 'indexeddb', migrated: true };
  }

  root.AureonCopyChoice = Object.freeze({ chooseStored, choosePrimary });
})(typeof window !== 'undefined' ? window : globalThis);
