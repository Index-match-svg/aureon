/* Aureon v14 — estado consolidado de uma fatura. */
(() => {
  'use strict';

  const cents = value => Math.round((Number(value) || 0) * 100);

  // Centraliza a composição: valor faturado, pagamentos efetivos,
  // compromissos (efetivos + agendados), saldo aberto e situação.
  function invoiceState({ bill, paid, committed, due, today }) {
    const billCents = cents(bill);
    const paidCents = cents(paid);
    const committedCents = cents(committed);
    const openCents = Math.max(0, billCents - committedCents);
    const amount = billCents / 100;
    const paidAmount = paidCents / 100;
    const committedAmount = committedCents / 100;
    const open = openCents / 100;
    const status = amount <= 0 ? 'sem-fatura'
      : open <= 0 ? (paidCents >= billCents ? 'paga' : 'agendada')
      : due < today ? 'vencida'
      : committedCents > 0 ? 'parcial' : 'aberta';
    return Object.freeze({
      bill: amount,
      paid: paidAmount,
      committed: committedAmount,
      open,
      due,
      status,
      overdue: status === 'vencida'
    });
  }

  window.AureonInvoiceState = Object.freeze({ invoiceState });
})();
