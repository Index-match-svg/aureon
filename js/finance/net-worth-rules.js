/* Aureon v14 — dívida de cartão numa data histórica (patrimônio). */
(() => {
  'use strict';

  // Dívida de cartão ao fim do mês mk. Parcela de fatura futura só conta se a
  // compra já tinha sido feita até o fim daquele mês; sem isso, compra de
  // dezembro aparecia como dívida em meses anteriores (retroativo).
  function cardDebtAtMonth(cards, purchases, tx, mk, deps = {}) {
    const { addMonths, formatMonthKey, installmentAmount, billFor } = deps;
    if ([addMonths, formatMonthKey, installmentAmount, billFor].some(f => typeof f !== 'function')) {
      throw new TypeError('Dependências de calendário, parcelamento e fatura são obrigatórias');
    }
    const [y, mo] = String(mk).split('-').map(Number);
    const monthEnd = `${mk}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
    let totalCents = 0;
    (Array.isArray(cards) ? cards : []).forEach(c => {
      (Array.isArray(purchases) ? purchases : [])
        .filter(p => p && p.cardId === c.id && String(p.date || '') <= monthEnd)
        .forEach(p => {
          const n = Math.max(1, Number(p.installments) || 1);
          const start = p.month || formatMonthKey(p.date);
          for (let i = 0; i < n; i++) {
            const billMonth = addMonths(start, i);
            if (billMonth > mk) {
              totalCents += Math.round(installmentAmount(p, i) * 100);
            } else if (billMonth === mk) {
              const paid = (Array.isArray(tx) ? tx : [])
                .filter(x => x.type === 'transfer' && x.toCard === c.id
                  && x.cardMonth === mk && x.status !== 'pending' && x.date <= monthEnd)
                .reduce((a, x) => a + (Number(x.amount) || 0), 0);
              const bill = billFor(c.id, mk);
              if (bill > 0) {
                const openRatio = Math.max(0, Math.round((bill - paid) * 100) / 100) / bill;
                totalCents += Math.round(installmentAmount(p, i) * openRatio * 100);
              }
            }
          }
        });
    });
    return totalCents / 100;
  }

  window.AureonNetWorthRules = Object.freeze({ cardDebtAtMonth });
})();
