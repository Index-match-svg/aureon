/* Aureon v14 — cálculo do saldo de uma conta. */
(() => {
  'use strict';

  // Saldo inicial + movimentações realizadas até a data de referência.
  // Os valores são acumulados em centavos inteiros para evitar deriva decimal.
  function accountBalance(account, transactions, todayKey) {
    let cents = Math.round((Number(account.opening) || 0) * 100);
    transactions.forEach(transaction => {
      if (transaction.status === 'pending' || transaction.date > todayKey) return;
      const value = Math.round((Number(transaction.amount) || 0) * 100);
      if (transaction.type === 'income' && transaction.account === account.name) cents += value;
      else if (transaction.type === 'expense' && transaction.account === account.name) cents -= value;
      else if (transaction.type === 'transfer') {
        if (transaction.account === account.name) cents -= value;
        if (transaction.toAccount === account.name) cents += value;
      }
    });
    return cents / 100;
  }

  window.AureonAccountBalance = Object.freeze({ accountBalance });
})();
