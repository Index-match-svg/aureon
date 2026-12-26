/* Aureon v14 — regras puras de agenda de recorrências.
 * Não acessa DOM, armazenamento nem estado global do aplicativo.
 */
(() => {
  'use strict';
  const U = window.AureonCoreUtils;
  if (!U) throw new Error('AureonCoreUtils precisa ser carregado antes de recurring-rules.js');

  function recurringKey(id, month) {
    return String(id) + '|' + String(month);
  }

  function recurringDate(month, day) {
    if (!U.isValidMonth(month)) return '';
    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(year, monthNumber, 0).getDate();
    const safeDay = Math.min(Math.max(1, Number(day) || 1), lastDay);
    return month + '-' + String(safeDay).padStart(2, '0');
  }

  function isScheduledForMonth(rule, month) {
    return !!rule && rule.active !== false && U.isValidMonth(month)
      && U.isValidMonth(rule.startMonth) && month >= rule.startMonth
      && (!rule.endMonth || month <= rule.endMonth);
  }

  function hasOccurrence(rule, month, transactions) {
    if (!rule) return false;
    const key = recurringKey(rule.id, month);
    return (Array.isArray(rule.generated) && rule.generated.includes(month))
      || (Array.isArray(transactions) && transactions.some(tx => tx.recurringKey === key));
  }

  window.AureonRecurringRules = Object.freeze({
    recurringKey, recurringDate, isScheduledForMonth, hasOccurrence
  });
})();
