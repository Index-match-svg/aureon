(function (root) {
  'use strict';
  // Regra única (Etapa 3): confirmado = pago/recebido com data até hoje.
  // Pago com data futura e pendente são previstos; pendente vencido é vencido.
  function classify(x, todayStr) {
    if (x.status === 'pending') return x.date < todayStr ? 'vencido' : 'previsto';
    return x.date <= todayStr ? 'confirmado' : 'previsto';
  }
  function sumBy(arr, type, todayStr, states) {
    return Math.round(arr.filter(x => x.type === type && states.includes(classify(x, todayStr)))
      .reduce((t, x) => t + (Number(x.amount) || 0), 0) * 100) / 100;
  }
  const sumConfirmed = (arr, type, todayStr) => sumBy(arr, type, todayStr, ['confirmado']);
  const sumForecast = (arr, type, todayStr) => sumBy(arr, type, todayStr, ['previsto', 'vencido']);
  root.AureonEntryState = Object.freeze({ classify, sumConfirmed, sumForecast });
})(typeof window !== 'undefined' ? window : globalThis);
