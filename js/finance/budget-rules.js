/* Aureon v14 — cálculo puro de limite acumulado por rollover de orçamento. */
(() => {
  'use strict';

  function calculateCarry(baseAmount, monthlySpent) {
    const base = Number(baseAmount) || 0;
    if (!base || !Array.isArray(monthlySpent)) return 0;
    let carry = 0;
    for (const spentAmount of monthlySpent) {
      const effective = round2(base + carry);
      const leftover = round2(effective - (Number(spentAmount) || 0));
      carry = Math.min(base, Math.max(0, leftover));
    }
    return round2(carry);
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  window.AureonBudgetRules = Object.freeze({ calculateCarry });
})();
