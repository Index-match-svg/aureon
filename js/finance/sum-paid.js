(function (root) {
  'use strict';

  function sumPaid(arr, type) {
    return Math.round(
      arr.filter(x => x.type === type && x.status !== 'pending')
        .reduce((total, x) => total + (Number(x.amount) || 0), 0) * 100
    ) / 100;
  }

  root.AureonSumPaid = Object.freeze({ sumPaid });
})(typeof window !== 'undefined' ? window : globalThis);
