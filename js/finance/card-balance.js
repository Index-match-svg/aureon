/* Aureon v14 — cálculo do saldo comprometido em compras parceladas. */
(() => {
  'use strict';

  function installmentIndex(purchase, monthKey, deps) {
    const count = Math.max(1, Number(purchase.installments) || 1);
    const start = purchase.month || String(purchase.date || '').slice(0, 7);
    for (let i = 0; i < count; i++) {
      if (deps.addMonths(start, i) === monthKey) return i;
    }
    return -1;
  }

  // Distribui o saldo aberto em centavos entre as compras da fatura.
  // O método dos maiores restos garante que a soma alocada seja exatamente
  // o saldo da fatura, sem arredondar cada compra de forma independente.
  function allocateOpenCents(purchases, cardId, monthKey, billCents, paidCents, deps) {
    const rows = [];
    (Array.isArray(purchases) ? purchases : []).forEach(p => {
      if (!p || p.cardId !== cardId) return;
      const index = installmentIndex(p, monthKey, deps);
      if (index < 0) return;
      const cents = Math.max(0, Math.round(deps.installmentAmount(p, index) * 100));
      if (cents) rows.push({ id: String(p.id || ''), cents });
    });
    const totalCents = rows.reduce((sum, row) => sum + row.cents, 0);
    if (!rows.length || billCents <= 0 || totalCents <= 0) return new Map();
    const openCents = Math.max(0, billCents - paidCents);
    const denominator = billCents;
    const allocations = rows.map((row, index) => {
      const exact = row.cents * openCents / denominator;
      const floor = Math.floor(exact);
      return { ...row, index, allocated: floor, remainder: exact - floor };
    });
    let remainder = Math.max(0, Math.min(openCents,
      openCents - allocations.reduce((sum, row) => sum + row.allocated, 0)));
    allocations.sort((a, b) => b.remainder - a.remainder
      || a.id.localeCompare(b.id) || a.index - b.index);
    for (let i = 0; i < remainder; i++) allocations[i % allocations.length].allocated++;
    return new Map(allocations.map(row => [row.index, row.allocated]));
  }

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
      if (paidCents === 0 || !purchase.cardId) {
        sumCents += installmentCents;
        continue;
      }

      const bill = deps.billTotal(purchase.cardId, monthKey);
      const billCents = bill == null ? installmentCents : Math.round(bill * 100);
      const purchases = deps.purchases;
      if (Array.isArray(purchases)) {
        const allocations = allocateOpenCents(
          purchases, purchase.cardId, monthKey, billCents, paidCents, deps
        );
        const targetIndex = installmentIndex(purchase, monthKey, deps);
        const target = purchases.filter(p => p && p.cardId === purchase.cardId)
          .findIndex(p => p === purchase);
        sumCents += allocations.get(target) || 0;
      } else {
        const openCents = Math.max(0, billCents - paidCents);
        sumCents += billCents > 0
          ? Math.round(installmentCents * openCents / billCents)
          : 0;
      }
    }
    return sumCents / 100;
  }

  window.AureonCardBalance = Object.freeze({ purchaseRemaining });
})();
