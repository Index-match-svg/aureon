/* Aureon v14 — efeito de lançamentos no fluxo de caixa. */
(() => {
  'use strict';

  // null significa que o lançamento já está contabilizado em outro lugar
  // (fatura) ou é neutro (transferência entre contas conhecidas).
  function cashEffect(transaction, accountNames) {
    const value = Number(transaction.amount) || 0;
    if (transaction.type === 'income') return value;
    if (transaction.type === 'expense') return -value;
    if (transaction.type === 'transfer') {
      if (transaction.toCard) return transaction.status === 'pending' ? null : -value;
      const fromKnown = accountNames.has(transaction.account);
      const toKnown = transaction.toAccount && accountNames.has(transaction.toAccount);
      if (fromKnown && toKnown) return null;
      if (fromKnown) return -value;
      if (toKnown) return value;
      return null;
    }
    return null;
  }

  window.AureonCashflowRules = Object.freeze({ cashEffect });
})();
