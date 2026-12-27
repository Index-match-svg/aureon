/* Aureon v14 — agregação pura de lançamentos por categoria. */
(() => {
  'use strict';

  function byCategory(arr, type = 'expense') {
    const map = {};
    arr
      .filter(x => x.type === type && x.status !== 'pending')
      .forEach(x => {
        const cat = x.category || 'Outros';
        map[cat] = (map[cat] || 0) + (Number(x.amount) || 0);
      });
    return Object.entries(map)
      .map(([key, value]) => [key, Math.round(value * 100) / 100])
      .sort((a, b) => b[1] - a[1]);
  }

  window.AureonCategoryRules = Object.freeze({ byCategory });
})();
