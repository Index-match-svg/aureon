/* Aureon v14 — cálculo do saldo comprometido em compras parceladas. */
(() => {
  'use strict';

  function purchaseRemaining(purchase, deps) {
    const total = Math.max(1, Number(purchase.installments) || 1);
    let sumCents = 0;
    for (let i = 0; i < total; i++) {
      const monthKey = deps.addMonths(deps.startMonth, i);
      const installmentCents = Math.round(deps.installmentAmount(purchase, i) * 100);
      if (!installmentCents) continue;

      const paidCents = purchase.cardId
        ? Math.round(deps.paidTotal(purchase.cardId, monthKey) * 100)
        : 0;

      // Meses anteriores sem pagamento registrado são presumidos quitados fora do app.
      if (monthKey < deps.currentMonth && paidCents === 0) continue;
      if (paidCents === 0) {
        sumCents += installmentCents;
        continue;
      }

      const bill = purchase.cardId ? deps.billTotal(purchase.cardId, monthKey) : null;
      const billCents = bill == null ? installmentCents : Math.round(bill * 100);
      const openCents = Math.max(0, billCents - paidCents);
      sumCents += billCents > 0
        ? Math.round(installmentCents * openCents / billCents)
        : 0;
    }
    return sumCents / 100;
  }

  window.AureonCardBalance = Object.freeze({ purchaseRemaining });
})();
