(function (root) {
  'use strict';
  // Comparativo entre períodos de mesma duração (Etapa 3).
  function compare(current, previous) {
    const diff = Math.round((current - previous) * 100) / 100;
    const pct = previous === 0 ? (current === 0 ? 0 : null)
      : Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
    return { current, previous, diff, pct };
  }
  root.AureonPeriodCompare = Object.freeze({ compare });
})(typeof window !== 'undefined' ? window : globalThis);
