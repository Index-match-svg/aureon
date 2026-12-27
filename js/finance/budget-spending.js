/* Aureon v14 — composição pura de gastos e rollover de orçamento.
 * Não acessa DOM, armazenamento nem estado global do aplicativo.
 */
(() => {
  'use strict';

  function budgetSpentForMonth(monthTransactions, virtualTransactions, monthKey, currentMonthKey, category, round) {
    if (typeof round !== 'function') {
      throw new TypeError('Função de arredondamento é obrigatória');
    }
    const real = round((Array.isArray(monthTransactions) ? monthTransactions : [])
      .filter(tx => tx.type === 'expense' && (tx.category || 'Outros') === category)
      .reduce((total, tx) => total + (Number(tx.amount) || 0), 0));
    const virtual = monthKey > currentMonthKey
      ? round((Array.isArray(virtualTransactions) ? virtualTransactions : [])
        .filter(tx => tx.type === 'expense' && tx.category === category)
        .reduce((total, tx) => total + (Number(tx.amount) || 0), 0))
      : 0;
    return { real, virtual, total: round(real + virtual) };
  }

  function budgetCarryForMonth(monthKey, category, budgets, rollover, deps = {}) {
    const { isValidMonth, addMonths, diffMonths, spentForMonth, calculateCarry } = deps;
    if ([isValidMonth, addMonths, diffMonths, spentForMonth, calculateCarry]
      .some(fn => typeof fn !== 'function')) {
      throw new TypeError('Dependências de calendário e orçamento são obrigatórias');
    }
    const base = Number((budgets || {})[category]) || 0;
    const cfg = rollover && rollover[category];
    if (!base || !cfg) return 0;
    const since = isValidMonth(cfg.since) ? cfg.since : monthKey;
    if (monthKey <= since) return 0;

    const monthlySpent = [];
    for (let key = since; key < monthKey; key = addMonths(key, 1)) {
      monthlySpent.push(spentForMonth(key, category).total);
      if (diffMonths(since, key) > 60) break; // trava de segurança original.
    }
    return calculateCarry(base, monthlySpent);
  }

  window.AureonBudgetSpending = Object.freeze({
    budgetSpentForMonth,
    budgetCarryForMonth
  });
})();
