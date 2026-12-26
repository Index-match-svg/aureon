/* Aureon v14 — composição pura de recorrências reais e virtuais.
 * Não acessa DOM, armazenamento nem estado global do aplicativo.
 */
(() => {
  'use strict';

  function virtualRecurringForMonth(recurring, transactions, month, deps = {}) {
    if (typeof deps.isValidMonth !== 'function' ||
        typeof deps.isScheduledForMonth !== 'function' ||
        typeof deps.hasOccurrence !== 'function' ||
        typeof deps.recurringDate !== 'function' ||
        typeof deps.round !== 'function') {
      throw new TypeError('Dependências de agenda e arredondamento são obrigatórias');
    }
    if (!deps.isValidMonth(month)) return [];

    return (Array.isArray(recurring) ? recurring : [])
      .filter(rule => deps.isScheduledForMonth(rule, month)
        && !deps.hasOccurrence(rule, month, transactions))
      .map(rule => {
        const date = deps.recurringDate(month, rule.day);
        const day = Number(date.slice(8, 10));
        return {
          recId: rule.id,
          type: rule.type,
          amount: deps.round(Number(rule.amount) || 0),
          description: rule.description,
          category: rule.category || 'Outros',
          account: rule.account,
          day,
          date,
          virtual: true
        };
      })
      .sort((a, b) => a.day - b.day
        || String(a.description).localeCompare(String(b.description), 'pt-BR'));
  }

  function recurringTotalsForMonth(transactions, virtual, month, round) {
    if (typeof round !== 'function') {
      throw new TypeError('Função de arredondamento é obrigatória');
    }
    const tx = Array.isArray(transactions) ? transactions : [];
    const generated = tx.filter(t => t.recurringKey
      && String(t.recurringKey).split('|')[1] === month
      && ['income', 'expense'].includes(t.type));
    const projected = Array.isArray(virtual) ? virtual : [];
    const sum = (list, type) => round(list
      .filter(item => item.type === type)
      .reduce((total, item) => total + (Number(item.amount) || 0), 0));

    const generatedIncome = sum(generated, 'income');
    const generatedExpense = sum(generated, 'expense');
    const virtualIncome = sum(projected, 'income');
    const virtualExpense = sum(projected, 'expense');

    return {
      generated,
      virtual: projected,
      generatedIncome,
      generatedExpense,
      virtualIncome,
      virtualExpense,
      income: round(generatedIncome + virtualIncome),
      expense: round(generatedExpense + virtualExpense)
    };
  }

  window.AureonRecurringProjection = Object.freeze({
    virtualRecurringForMonth,
    recurringTotalsForMonth
  });
})();
