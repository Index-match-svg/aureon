/* Aureon v14 — composição pura da visão projetada de um mês.
 * Não acessa DOM, armazenamento nem estado global do aplicativo.
 */
(() => {
  'use strict';

  function monthProjection({
    monthKey,
    currentMonthKey,
    isValidMonth,
    diffMonths,
    recurringTotalsForMonth,
    projectCashflow,
    cards = [],
    addMonths,
    dueDate,
    cardInvoiceState,
    round
  } = {}) {
    if (typeof isValidMonth !== 'function' ||
        typeof diffMonths !== 'function' ||
        typeof recurringTotalsForMonth !== 'function' ||
        typeof projectCashflow !== 'function' ||
        typeof addMonths !== 'function' ||
        typeof dueDate !== 'function' ||
        typeof cardInvoiceState !== 'function' ||
        typeof round !== 'function') {
      throw new TypeError('Dependências da projeção mensal são obrigatórias');
    }
    if (!isValidMonth(monthKey) || monthKey <= currentMonthKey) return null;

    const horizon = diffMonths(currentMonthKey, monthKey) + 1;
    const totals = recurringTotalsForMonth(monthKey);
    const generated = Array.isArray(totals.generated) ? totals.generated : [];
    const virtual = Array.isArray(totals.virtual) ? totals.virtual : [];
    const items = [
      ...generated.map(t => ({
        recId: String(t.recurringKey).split('|')[0],
        type: t.type,
        amount: round(Number(t.amount) || 0),
        description: t.description,
        category: t.category || 'Outros',
        account: t.account,
        day: Number(String(t.date).slice(8, 10)) || 1,
        date: t.date,
        virtual: false,
        status: t.status
      })),
      ...virtual
    ].sort((a, b) => a.day - b.day
      || String(a.description).localeCompare(String(b.description), 'pt-BR'));

    let entry = null;
    if (horizon <= 12) {
      const projection = projectCashflow(horizon);
      entry = (projection && Array.isArray(projection.projections)
        ? projection.projections : []).find(item => item.month === monthKey) || null;
    }

    const cardDue = entry ? entry.cardDue : round((Array.isArray(cards) ? cards : []).reduce((sum, card) => {
      const dueDay = Number(card.due) || 1;
      const closeDay = Number(card.close) || 1;
      const billKey = dueDay <= closeDay ? addMonths(monthKey, -1) : monthKey;
      if (dueDate(card, billKey).slice(0, 7) !== monthKey) return sum;
      return sum + cardInvoiceState(card, billKey).open;
    }, 0));
    const otherFlow = entry ? entry.otherFlow : 0;
    const recIncome = entry ? entry.recIncome : totals.income;
    const recExpense = entry ? entry.recExpense : totals.expense;

    return {
      month: monthKey,
      items,
      totals,
      cardDue,
      otherFlow,
      recIncome,
      recExpense,
      result: round(recIncome - recExpense - cardDue + otherFlow),
      endBalance: entry ? entry.projectedBalance : null,
      prevBalance: entry ? entry.prevBalance : null,
      beyondHorizon: horizon > 12
    };
  }

  window.AureonMonthProjection = Object.freeze({ monthProjection });
})();
