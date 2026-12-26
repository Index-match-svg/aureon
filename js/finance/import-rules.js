/* Aureon v14 — classificação pura de linhas importadas. */
(() => {
  'use strict';

  function classifyImportRow(row, existingTx = []) {
    if (row.externalId && existingTx.some(t => t.externalId && t.externalId === row.externalId)) return 'duplicate';
    const text = String(row.description || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const wantType = Number(row.amount) >= 0 ? 'income' : 'expense';
    const match = existingTx.find(t => t.status === 'pending' && (t.type === wantType || !t.type) && t.date === row.date && Math.abs(Number(t.amount) - Math.abs(Number(row.amount))) < 0.01);
    if (match) return 'reconcile';
    if (Number(row.amount) < 0 && /fatura|pagamento\s+cartao|pgto\s+cartao/i.test(text)) return 'card_payment';
    if (/transf/i.test(text)) return 'transfer';
    return 'new';
  }

  function classifyImportBatch(rows, existingTx = []) {
    const seenExternal = new Set(existingTx.map(t => t.externalId).filter(Boolean));
    const usedPending = new Set();
    return rows.map(row => {
      if (row.externalId && seenExternal.has(row.externalId)) return { classification: 'duplicate' };
      if (row.externalId) seenExternal.add(row.externalId);
      const wantType = Number(row.amount) >= 0 ? 'income' : 'expense';
      const match = existingTx.find(t => !usedPending.has(t.id) && t.status === 'pending' && (t.type === wantType || !t.type) && t.date === row.date && Math.abs(Number(t.amount) - Math.abs(Number(row.amount))) < 0.01);
      if (match) {
        usedPending.add(match.id);
        return { classification: 'reconcile', reconcileId: match.id };
      }
      return { classification: classifyImportRow(row, []) };
    });
  }

  const classifyImportRows = (rows, existingTx = []) =>
    classifyImportBatch(rows, existingTx).map(item => item.classification);

  window.AureonImportRules = Object.freeze({ classifyImportRow, classifyImportBatch, classifyImportRows });
})();
