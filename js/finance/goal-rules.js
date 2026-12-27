/* Aureon v14 — regras puras de progresso e prazo das metas. */
(() => {
  'use strict';

  function goalProgress(goal) {
    const target = Math.max(0.01, Number(goal.target) || 0);
    const saved = Math.max(0, Number(goal.saved) || 0);
    return { target, saved, percent: Math.min(100, (saved / target) * 100) };
  }

  function goalDeadlinePlan(goal, { todayKey, currentMonth, diffMonths }) {
    const left = Math.max(0, (Number(goal.target) || 0) - (Number(goal.saved) || 0));
    if (left <= 0) return { status: 'completed', left, deadlineBR: '', months: 0, monthlyAmount: 0 };
    if (!goal.deadline) return { status: 'none', left, deadlineBR: '', months: 0, monthlyAmount: 0 };
    const deadline = String(goal.deadline);
    const deadlineBR = deadline.split('-').reverse().join('/');
    if (deadline < todayKey) return { status: 'overdue', left, deadlineBR, months: 0, monthlyAmount: 0 };
    // Meses inclusivos: guardar neste mês e no mês do prazo conta os dois.
    const months = Math.max(1, diffMonths(currentMonth, deadline.slice(0, 7)) + 1);
    return { status: 'active', left, deadlineBR, months, monthlyAmount: left / months };
  }

  window.AureonGoalRules = Object.freeze({ goalProgress, goalDeadlinePlan });
})();
