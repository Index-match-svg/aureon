/* Aureon v14 — regras puras de calendário e parcelamento de cartão.
 * Implementações preservadas da v13.6.0; dependência explícita dos utilitários.
 */
(() => {
  'use strict';
  const U = window.AureonCoreUtils;
  if (!U) throw new Error('AureonCoreUtils precisa ser carregado antes de card-dates.js');

  function purchaseInstallmentForMonth(p, targetMonth) {
    const startMonth = p.month || U.formatMonthKey(p.date);
    const totalInst = Math.max(1, Number(p.installments) || 1);
    const idx = U.diffMonths(startMonth, targetMonth);
    if (idx >= 0 && idx < totalInst) return instAmount(p, idx);
    return 0;
  }

  function instAmount(p, idx) {
    const n = Math.max(1, Number(p.installments) || 1);
    const tot = Math.round((Number(p.amount) || 0) * 100);
    if (!Number.isInteger(idx) || idx < 0 || idx >= n) return 0;
    const base = Math.floor(tot / n);
    return (idx === n - 1 ? tot - base * (n - 1) : base) / 100;
  }

  function dueDate(c, billKey) {
    const close = Number(c.close) || 1, due = Number(c.due) || 1;
    const key = due <= close ? U.addMonths(billKey, 1) : billKey;
    const [y, m] = key.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return `${key}-${String(Math.min(due, last)).padStart(2, '0')}`;
  }

  function billingMonth(date, card) {
    const key = U.formatMonthKey(date);
    const day = Number(String(date).slice(8, 10)) || 1;
    if (!card) return key;
    const [y, m] = key.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const closeDay = Math.min(Number(card.close) || 1, lastDay);
    return day >= closeDay ? U.addMonths(key, 1) : key;
  }

  function validateInvoicePayment(amount, open) {
    return Number.isFinite(amount) && amount > 0 && Math.round(amount * 100) <= Math.round(open * 100);
  }

  window.AureonCardDates = Object.freeze({
    purchaseInstallmentForMonth, instAmount, dueDate, billingMonth, validateInvoicePayment
  });
})();
