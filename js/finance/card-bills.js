/* Aureon v14 — composição pura de faturas e despesas parceladas. */
(() => {
  'use strict';

  const cents = value => Math.round((Number(value) || 0) * 100);

  // Soma somente as parcelas do cartão no mês de faturamento solicitado.
  function cardBill(purchases, cardId, monthKey, installmentForMonth) {
    if (typeof installmentForMonth !== 'function') {
      throw new TypeError('installmentForMonth precisa ser uma função');
    }
    const rows = Array.isArray(purchases) ? purchases : [];
    const total = rows
      .filter(p => p && p.cardId === cardId)
      .reduce((sum, p) => sum + cents(installmentForMonth(p, monthKey)), 0);
    return total / 100;
  }

  // Projeta cada parcela como despesa categorizada, sem alterar saldo de contas.
  function cardCharges(purchases, cards, { formatMonthKey, addMonths, installmentAmount } = {}) {
    if (typeof formatMonthKey !== 'function' || typeof addMonths !== 'function'
      || typeof installmentAmount !== 'function') {
      throw new TypeError('Dependências de calendário e parcelamento são obrigatórias');
    }
    const cardRows = Array.isArray(cards) ? cards : [];
    const out = [];
    (Array.isArray(purchases) ? purchases : []).forEach(p => {
      if (!p) return;
      const count = Math.max(1, Number(p.installments) || 1);
      const start = p.month || formatMonthKey(p.date);
      const card = cardRows.find(c => c && c.id === p.cardId);
      for (let i = 0; i < count; i++) {
        const month = addMonths(start, i);
        const [year, monthNumber] = month.split('-').map(Number);
        const lastDay = new Date(year, monthNumber, 0).getDate();
        const day = Math.min(Number(String(p.date).slice(8, 10)) || 1, lastDay);
        out.push({
          id: p.id + '#' + i,
          type: 'expense',
          amount: installmentAmount(p, i),
          description: `${p.description} (${i + 1}/${count})`,
          category: p.category || 'Compras',
          date: `${month}-${String(day).padStart(2, '0')}`,
          account: card ? card.name : 'Cartão',
          status: 'paid',
          cardCharge: true,
          cardId: p.cardId
        });
      }
    });
    return out;
  }

  window.AureonCardBills = Object.freeze({ cardBill, cardCharges });
})();
