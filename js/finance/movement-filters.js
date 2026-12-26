/* Aureon v14 — regras puras de filtragem das movimentações. */
(() => {
  'use strict';

  function normalizeMovementSearch(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function filterMovementTransactions(transactions, filters, monthKey, { formatMonthKey, money }) {
    const query = normalizeMovementSearch(filters.query);
    return transactions.filter(x => {
      const okType = filters.type === 'all' || x.type === filters.type;
      const okCategory = filters.category === 'all' || x.category === filters.category;
      const okStatus = filters.status === 'all' || (x.status || 'paid') === filters.status;
      const okPeriod = filters.period !== 'month' || formatMonthKey(x.date) === monthKey;
      const dateBR = /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || ''))
        ? String(x.date).split('-').reverse().join('/') : '';
      const amountBR = Number.isFinite(Number(x.amount)) ? money(Number(x.amount)) : '';
      const searchable = normalizeMovementSearch(
        (x.description || '') + ' ' + (x.category || '') + ' ' + (x.account || '') + ' ' +
        (x.amount || '') + ' ' + amountBR + ' ' + (x.date || '') + ' ' + dateBR + ' ' + (x.toAccount || '')
      );
      return okType && okCategory && okStatus && okPeriod && (!query || searchable.includes(query));
    });
  }

  window.AureonMovementFilters = Object.freeze({ normalizeMovementSearch, filterMovementTransactions });
})();
