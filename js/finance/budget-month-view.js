/* Aureon v14 — composição dos dados mensais da visão de orçamento.
 * Mantém a regra de negócio independente do DOM e do estado global.
 */
(() => {
  'use strict';

  function budgetMonthView({
    monthKey, currentMonthKey, monthTransactions, virtualTransactions,
    categories, budgets, spentForCategory, carryForCategory,
    rolloverEnabled, round
  } = {}) {
    if ([spentForCategory, carryForCategory, rolloverEnabled, round]
      .some(fn => typeof fn !== 'function')) {
      throw new TypeError('Dependências da visão mensal de orçamento são obrigatórias');
    }
    const mk = String(monthKey || '');
    const isFuture = mk > String(currentMonthKey || '');
    const month = Array.isArray(monthTransactions) ? monthTransactions : [];
    const virtual = isFuture && Array.isArray(virtualTransactions) ? virtualTransactions : [];
    const pending = type => round(month
      .filter(tx => tx.type === type && tx.status === 'pending')
      .reduce((total, tx) => total + (Number(tx.amount) || 0), 0));
    const virtualTotal = type => round(virtual
      .filter(tx => tx.type === type)
      .reduce((total, tx) => total + (Number(tx.amount) || 0), 0));
    const budget = budgets || {};
    const rows = (Array.isArray(categories) ? categories : [])
      .filter(category => budget[category] > 0 || spentForCategory(category).total > 0)
      .map(category => {
        const spent = spentForCategory(category);
        const base = Number(budget[category]) || 0;
        const carry = carryForCategory(category);
        const limit = round(base + carry);
        const pct = limit > 0 ? (spent.total / limit) * 100 : 0;
        const alert = limit > 0 && pct >= 100 ? 'over' : limit > 0 && pct >= 80 ? 'warn' : '';
        return {
          category, base, carry, limit, spentReal: spent.real, spentVirtual: spent.virtual,
          spent: spent.total, pct, alert, rollover: !!rolloverEnabled(category)
        };
      });
    const budgeted = rows.filter(row => row.base > 0);
    const payableReal = pending('expense');
    const payableVirtual = virtualTotal('expense');
    const receivableReal = pending('income');
    const receivableVirtual = virtualTotal('income');
    return {
      month: mk, isFuture, virtual,
      hasReal: month.length > 0, hasVirtual: virtual.length > 0,
      payableReal, payableVirtual, receivableReal, receivableVirtual,
      payable: round(payableReal + payableVirtual),
      receivable: round(receivableReal + receivableVirtual),
      rows,
      totalLimit: round(budgeted.reduce((total, row) => total + row.limit, 0)),
      totalBase: round(budgeted.reduce((total, row) => total + row.base, 0)),
      totalCarry: round(budgeted.reduce((total, row) => total + row.carry, 0)),
      totalSpent: round(budgeted.reduce((total, row) => total + row.spent, 0)),
      totalSpentVirtual: round(budgeted.reduce((total, row) => total + row.spentVirtual, 0))
    };
  }

  window.AureonBudgetMonthView = Object.freeze({ budgetMonthView });
})();
