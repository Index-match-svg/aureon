/* Aureon v14 — regras puras de pagamentos e compromissos de faturas. */
(() => {
  'use strict';

  const cents = value => Math.round((Number(value) || 0) * 100);

  // Só pagamentos com data efetiva até hoje reduzem o saldo financeiro já pago.
  function paymentsFor(transactions, cardId, monthKey, todayKey) {
    return (Array.isArray(transactions) ? transactions : []).filter(tx =>
      tx.type === 'transfer' && tx.toCard && tx.status !== 'pending'
      && tx.date <= todayKey
      && (!cardId || tx.toCard === cardId)
      && (!monthKey || tx.cardMonth === monthKey)
    );
  }

  // Inclui pagamentos futuros agendados: reservam a fatura e evitam pagamento duplicado.
  function committedTotal(transactions, cardId, monthKey) {
    return (Array.isArray(transactions) ? transactions : [])
      .filter(tx => tx.type === 'transfer' && tx.toCard === cardId
        && tx.status !== 'pending' && tx.cardMonth === monthKey)
      .reduce((sum, tx) => sum + cents(tx.amount), 0) / 100;
  }

  function paidTotal(transactions, cardId, monthKey, todayKey) {
    return paymentsFor(transactions, cardId, monthKey, todayKey)
      .reduce((sum, tx) => sum + cents(tx.amount), 0) / 100;
  }

  function paidInvoiceMonths(transactions, cardId) {
    return new Set((Array.isArray(transactions) ? transactions : [])
      .filter(tx => tx.type === 'transfer' && tx.toCard === cardId
        && tx.status !== 'pending' && tx.cardMonth)
      .map(tx => tx.cardMonth));
  }

  window.AureonCardPayments = Object.freeze({
    paymentsFor, committedTotal, paidTotal, paidInvoiceMonths
  });
})();
