(function (root) {
  'use strict';
  const JOURNAL_MAX = 10;
  const SNAPSHOTS_MAX = 7;
  const cloneData = o => JSON.parse(JSON.stringify(o));
  function recordCount(o) {
    return ['tx', 'goals', 'cards', 'purchases', 'recurring']
      .reduce((a, k) => a + (o && Array.isArray(o[k]) ? o[k].length : 0), 0);
  }
  function addJournalEntry(list, entry) { return [entry, ...list].slice(0, JOURNAL_MAX); }
  function addSnapshot(list, snap) {
    const sorted = [snap, ...list.filter(x => x.id !== snap.id)]
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return { kept: sorted.slice(0, SNAPSHOTS_MAX), pruned: sorted.slice(SNAPSHOTS_MAX) };
  }
  root.AureonJournal = Object.freeze({ JOURNAL_MAX, SNAPSHOTS_MAX, cloneData, recordCount, addJournalEntry, addSnapshot });
})(typeof window !== 'undefined' ? window : globalThis);
