/* Aureon v14 — utilitários centrais extraídos da v13.6.0.
 * Mantém as implementações originais; não altera regras ou formatos.
 * Script clássico intencionalmente: a aplicação ainda usa um IIFE clássico.
 */
(() => {
  'use strict';

  function parseMoney(value) {
    if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 ? Math.round(value * 100) / 100 : NaN;
    let s = String(value ?? '').trim().replace(/\s+/g, '');
    if (!s) return NaN;
    s = s.replace(/^R\$/i, '');
    let sign = 1;
    if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1).replace(/^R\$/i, ''); }
    if (s.startsWith('+')) s = s.slice(1);
    else if (s.startsWith('-')) { sign = -sign; s = s.slice(1); }
    let normalized = null;
    if (s.includes(',')) {
      const m = s.match(/^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/);
      if (m) normalized = m[1].replace(/\./g, '') + '.' + m[2];
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      normalized = s.replace(/\./g, '');
    } else if (/^\d+(\.\d{1,2})?$/.test(s)) {
      normalized = s;
    }
    if (normalized === null) return NaN;
    const n = sign * Number(normalized);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 + 0 : NaN;
  }

  function uid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function today() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatMonthKey(dateInput) {
    if (dateInput instanceof Date) {
      return `${dateInput.getFullYear()}-${String(dateInput.getMonth() + 1).padStart(2, '0')}`;
    }
    return String(dateInput || '').slice(0, 7);
  }

  function monthKeyToDate(key) {
    const [y, m] = String(key).split('-').map(Number);
    return new Date(y, (m || 1) - 1, 1);
  }

  function addMonths(key, delta) {
    const d = monthKeyToDate(key);
    d.setMonth(d.getMonth() + delta);
    return formatMonthKey(d);
  }

  function diffMonths(fromKey, toKey) {
    const [fy, fm] = fromKey.split('-').map(Number);
    const [ty, tm] = toKey.split('-').map(Number);
    return (ty - fy) * 12 + (tm - fm);
  }

  function formatMonthLabel(key) {
    return monthKeyToDate(key).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function csvSafe(val) {
    let s = String(val ?? '');
    const numeric = /^-?\d+([.,]\d+)?$/.test(s.trim());
    if (!numeric && /^[\s\uFEFF]*[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function isValidDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return false;
    const [y, m, dd] = String(d).split('-').map(Number);
    const dt = new Date(y, m - 1, dd);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === dd;
  }

  function isValidMonth(k) {
    if (!/^\d{4}-\d{2}$/.test(String(k || ''))) return false;
    const m = Number(String(k).slice(5, 7));
    return m >= 1 && m <= 12;
  }

  const centsOk = n => Number.isFinite(n) && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

  function sortTxDesc(arr) {
    const stableText = value => String(value ?? '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
    return arr.slice().sort((a, b) => {
      const dateOrder = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateOrder) return dateOrder;
      const createdOrder = String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      if (createdOrder) return createdOrder;
      // Importações CSV/OFX não possuem createdAt. Desempatar pelo conteúdo
      // visível evita que UUIDs aleatórios mudem a ordem entre importações.
      for (const key of ['description', 'type', 'category', 'account', 'toAccount']) {
        const order = stableText(a[key]).localeCompare(stableText(b[key]), 'pt-BR');
        if (order) return order;
      }
      const amountOrder = (Number(a.amount) || 0) - (Number(b.amount) || 0);
      return amountOrder;
    });
  }

  window.AureonCoreUtils = Object.freeze({
    parseMoney, uid, today, formatMonthKey, monthKeyToDate, addMonths,
    diffMonths, formatMonthLabel, esc, csvSafe, isValidDate, isValidMonth,
    centsOk, sortTxDesc
  });
})();
