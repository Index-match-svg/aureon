/* Aureon v14 — regras puras de calendário e quitação de compras parceladas. */
(() => {
  'use strict';
  const U = window.AureonCoreUtils;
  if (!U) throw new Error('AureonCoreUtils precisa ser carregado antes de purchase-rules.js');

  function purchaseMonths(purchase) {
    const count = Math.max(1, Number(purchase.installments) || 1);
    const start = purchase.month || U.formatMonthKey(purchase.date);
    return Array.from({ length: count }, (_, index) => U.addMonths(start, index));
  }

  function purchaseHasPaidInvoice(purchase, transactions) {
    const paidMonths = new Set((Array.isArray(transactions) ? transactions : [])
      .filter(tx => tx.type === 'transfer'
        && tx.toCard === purchase.cardId
        && tx.status !== 'pending'
        && tx.cardMonth)
      .map(tx => tx.cardMonth));
    return purchaseMonths(purchase).some(month => paidMonths.has(month));
  }

  window.AureonPurchaseRules = Object.freeze({ purchaseMonths, purchaseHasPaidInvoice });
})();
