(function (root) {
  'use strict';
  // Backup: validação e normalização (Etapa 4). Dependências explícitas;
  // normalizeData retorna { data, dropped } sem tocar globais.
  function create(deps) {
    const { SCHEMA, uid, isValidDate, isValidMonth, centsOk, billingMonth, defaultAccounts } = deps;
    function validateBackup(d) {
      const errors = [];
      if (!d || typeof d !== 'object' || Array.isArray(d)) return ['Estrutura do backup inválida.'];
      if ((Number(d.schema) || 0) > SCHEMA) return [`Backup de versão mais nova (schema ${d.schema}); atualize o Aureon antes de restaurar.`];
      ['tx', 'goals', 'cards', 'purchases'].forEach(k => {
        if (!Array.isArray(d[k])) errors.push(`Campo "${k}" ausente ou inválido.`);
      });
      ['recurring', 'accounts', 'templates'].forEach(k => {
        if (d[k] !== undefined && !Array.isArray(d[k])) errors.push(`Campo "${k}" inválido.`);
      });
      if (d.budgets !== undefined && (typeof d.budgets !== 'object' || d.budgets === null || Array.isArray(d.budgets))) errors.push('Campo "budgets" inválido.');
      if (d.budgetRollover !== undefined && (typeof d.budgetRollover !== 'object' || d.budgetRollover === null || Array.isArray(d.budgetRollover))) errors.push('Campo "budgetRollover" inválido.');
      if (d.meta !== undefined) {
        const isObjMeta = d.meta && typeof d.meta === 'object' && !Array.isArray(d.meta);
        if (!isObjMeta) errors.push('Campo "meta" inválido.');
        else if (d.meta.importBatches !== undefined && !Array.isArray(d.meta.importBatches)) {
          errors.push('Campo "meta.importBatches" inválido.');
        }
      }
      if (errors.length) return errors;
      const seenIds = new Set();
      const checkId = (x, label) => {
        if (x.id === undefined || x.id === null || x.id === '') return;
        const id = String(x.id);
        if (seenIds.has(id)) errors.push(`ID duplicado no backup (${label}: ${id}).`);
        seenIds.add(id);
      };
      const amount = (v, label, { min = 0, exclusive = false } = {}) => {
        const n = typeof v === 'number' ? v
          : (typeof v === 'string' && /^-?\d+(\.\d{1,2})?$/.test(v.trim())) ? Number(v) : NaN;
        if (!centsOk(n) || (exclusive ? n <= min : n < min)) errors.push(`Valor inválido em ${label}.`);
        return n;
      };
      const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
      d.tx.forEach((x, i) => {
        if (!isObj(x)) { errors.push(`Lançamento ${i + 1} inválido.`); return; }
        checkId(x, 'lançamento');
        if (!['income', 'expense', 'transfer'].includes(x.type)) errors.push(`Tipo de lançamento inválido (${x.type}).`);
        amount(x.amount, 'lançamento', { exclusive: true });
        if (!isValidDate(x.date)) errors.push(`Data inválida em lançamento (${x.date}).`);
        if (x.status !== undefined && !['paid', 'pending'].includes(x.status)) errors.push(`Status inválido em lançamento (${x.status}).`);
        if (x.cardMonth !== undefined && x.cardMonth !== '' && !isValidMonth(x.cardMonth)) errors.push(`Mês de fatura inválido (${x.cardMonth}).`);
      });
      d.goals.forEach(x => {
        if (!isObj(x)) { errors.push('Meta inválida.'); return; }
        checkId(x, 'meta');
        amount(x.target, 'meta', { exclusive: true });
        if (x.saved !== undefined) amount(x.saved, 'valor guardado da meta');
        if (x.deadline && !isValidDate(x.deadline)) errors.push(`Prazo de meta inválido (${x.deadline}).`);
        if (x.reserveAccount !== undefined && typeof x.reserveAccount !== 'string') errors.push('Conta de reserva da meta inválida.');
        if (x.history !== undefined) {
          if (!Array.isArray(x.history)) errors.push('Histórico de meta inválido.');
          else x.history.forEach(h => {
            if (!isObj(h) || !isValidDate(h.date) || !centsOk(Number(h.amount)) || Number(h.amount) === 0) errors.push('Item de histórico de meta inválido.');
            else checkId(h, 'histórico de meta');
          });
        }
      });
      d.cards.forEach(x => {
        if (!isObj(x)) { errors.push('Cartão inválido.'); return; }
        checkId(x, 'cartão');
        amount(x.limit, 'limite do cartão', { exclusive: true });
        ['close', 'due'].forEach(k => {
          if (!Number.isInteger(Number(x[k])) || Number(x[k]) < 1 || Number(x[k]) > 31) errors.push(`Dia de ${k === 'close' ? 'fechamento' : 'vencimento'} inválido (${x[k]}).`);
        });
      });
      d.purchases.forEach(x => {
        if (!isObj(x)) { errors.push('Compra inválida.'); return; }
        checkId(x, 'compra');
        amount(x.amount, 'compra', { exclusive: true });
        if (!isValidDate(x.date)) errors.push(`Data inválida em compra (${x.date}).`);
        if (x.installments !== undefined && (!Number.isInteger(Number(x.installments)) || Number(x.installments) < 1 || Number(x.installments) > 48)) errors.push(`Parcelas inválidas (${x.installments}).`);
        if (x.month !== undefined && x.month !== '' && !isValidMonth(x.month)) errors.push(`Mês de fatura inválido em compra (${x.month}).`);
      });
      (d.recurring || []).forEach(x => {
        if (!isObj(x)) { errors.push('Recorrência inválida.'); return; }
        checkId(x, 'recorrência');
        if (!['income', 'expense'].includes(x.type)) errors.push(`Tipo de recorrência inválido (${x.type}).`);
        amount(x.amount, 'recorrência', { exclusive: true });
        if (!isValidMonth(x.startMonth)) errors.push(`Mês inicial de recorrência inválido (${x.startMonth}).`);
        if (!Number.isInteger(Number(x.day)) || Number(x.day) < 1 || Number(x.day) > 31) errors.push(`Dia de recorrência inválido (${x.day}).`);
        if (x.endMonth && (!isValidMonth(x.endMonth) || x.endMonth < x.startMonth)) errors.push(`Mês final de recorrência inválido (${x.endMonth}).`);
      });
      const seenAccounts = new Set();
      (d.accounts || []).forEach(a => {
        if (!isObj(a) || typeof a.name !== 'string' || !a.name.trim()) { errors.push('Conta inválida no backup.'); return; }
        const key = a.name.trim().toLowerCase();
        if (seenAccounts.has(key)) errors.push(`Conta duplicada no backup (${a.name}).`);
        seenAccounts.add(key);
        if (a.opening !== undefined && !centsOk(Number(a.opening))) errors.push(`Saldo inicial inválido (${a.name}).`);
      });
      (d.templates || []).forEach(x => {
        if (!isObj(x)) { errors.push('Modelo de lançamento inválido.'); return; }
        checkId(x, 'modelo');
        if (!['income', 'expense'].includes(x.type)) errors.push(`Tipo de modelo inválido (${x.type}).`);
        amount(x.amount, 'modelo', { exclusive: true });
        if (x.status !== undefined && !['paid', 'pending'].includes(x.status)) errors.push(`Status inválido em modelo (${x.status}).`);
      });
      if (d.budgets) Object.entries(d.budgets).forEach(([k, v]) => amount(v, `orçamento de ${k}`));
      if (d.budgetRollover) Object.entries(d.budgetRollover).forEach(([k, v]) => {
        const ok = v === true || (v && typeof v === 'object' && !Array.isArray(v) && (v.since === undefined || v.since === '' || isValidMonth(v.since)));
        if (!ok) errors.push(`Rollover de orçamento inválido (${k}).`);
      });
      return errors;
    }

    function normalizeData(obj) {
      obj = obj && typeof obj === 'object' ? obj : {};
      const seen = new Set();
      const quarantine = Array.isArray(obj.meta && obj.meta.quarantine) ? obj.meta.quarantine.slice(-200) : [];
      const before = quarantine.length;
      // Registro inválido não é apagado: vai para meta.quarantine (inclui no backup) e o usuário é avisado.
      const keep = (kind, list, pred) => list.filter(x => {
        if (pred(x)) return true;
        quarantine.push({ kind, item: x, at: new Date().toISOString() });
        return false;
      });
      const cleanId = x => {
        let id = x.id ? String(x.id) : uid();
        if (seen.has(id)) id = uid();
        seen.add(id);
        return id;
      };
      const num = (v, min = 0) => { const n = Number(v); return Number.isFinite(n) && n >= min ? Math.round(n * 100) / 100 : null; };
      const arr = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
      // Contas: descarta contas fantasma legadas sem saldo inicial (ex.: "Transferência"
      // criada por aportes antigos em metas); com saldo inicial, preserva para não sumir dinheiro.
      const legacyGhosts = ['Transferência', 'Cartão de crédito'];
      let accounts = [];
      if (Array.isArray(obj.accounts)) {
        const seenNames = new Set();
        accounts = obj.accounts
          .filter(a => a && typeof a.name === 'string' && a.name.trim())
          .map(a => { const opening = Number(a.opening); return { name: a.name.trim(), opening: Number.isFinite(opening) ? Math.round(opening * 100) / 100 : 0 }; })
          .filter(a => {
            const key = a.name.toLowerCase();
            if (seenNames.has(key)) return false;
            seenNames.add(key);
            return !(legacyGhosts.includes(a.name) && a.opening === 0);
          });
      }
      if (!accounts.length) accounts = defaultAccounts();
      const cards = keep('cartão', arr(obj.cards), x => num(x.limit) > 0)
        .map(x => ({ ...x, id: cleanId(x), name: String(x.name || 'Cartão').slice(0, 60), limit: num(x.limit),
          close: Math.min(31, Math.max(1, Math.round(Number(x.close) || 1))),
          due: Math.min(31, Math.max(1, Math.round(Number(x.due) || 1))) }));
      const tx = keep('lançamento', arr(obj.tx), x => ['income', 'expense', 'transfer'].includes(x.type) && num(x.amount) > 0 && isValidDate(x.date))
        .map(x => {
          const y = { ...x, id: cleanId(x), amount: num(x.amount),
            description: String(x.description || 'Sem descrição').slice(0, 120),
            category: String(x.category || 'Outros'),
            account: String(x.account || '').trim(),
            status: x.status === 'pending' ? 'pending' : 'paid' };
          // Faturas lançadas no modelo antigo (despesa) viram pagamento de fatura
          if (y.invoiceKey && y.type === 'expense') {
            const [cid, mk] = String(y.invoiceKey).split('|');
            y.type = 'transfer'; y.toCard = cid; y.cardMonth = mk;
          }
          if (y.toAccount !== undefined) y.toAccount = String(y.toAccount || '').trim() || undefined;
          if (y.toCard !== undefined) y.toCard = String(y.toCard || '');
          if (y.cardMonth !== undefined && !isValidMonth(y.cardMonth)) delete y.cardMonth;
          if (x.origin !== undefined) y.origin = String(x.origin).slice(0, 32);
          if (x.externalId !== undefined) y.externalId = String(x.externalId).slice(0, 120);
          if (x.importBatch !== undefined) y.importBatch = String(x.importBatch).slice(0, 64);
          return y;
        });
      const goals = keep('meta', arr(obj.goals), x => num(x.target) > 0)
        .map(x => ({ ...x, id: cleanId(x), name: String(x.name || 'Meta').slice(0, 80), target: num(x.target),
          saved: num(x.saved) ?? 0, deadline: isValidDate(x.deadline) ? x.deadline : '',
          reserveAccount: typeof x.reserveAccount === 'string' ? x.reserveAccount.trim() : '',
          history: arr(x.history).filter(h => isValidDate(h.date) && Number.isFinite(Number(h.amount)) && Number(h.amount) !== 0)
            .map(h => ({ ...h, id: cleanId(h), amount: Math.round(Number(h.amount) * 100) / 100, note: String(h.note || '') })) }));
      const purchases = keep('compra', arr(obj.purchases), x => num(x.amount) > 0 && isValidDate(x.date))
        .map(x => ({ ...x, id: cleanId(x), cardId: String(x.cardId || ''), description: String(x.description || 'Compra').slice(0, 100),
          category: String(x.category || 'Compras'), amount: num(x.amount),
          installments: Math.min(48, Math.max(1, Math.round(Number(x.installments) || 1))),
          month: isValidMonth(x.month) ? x.month : billingMonth(x.date, cards.find(c => c.id === String(x.cardId || ''))) }));
      const recurring = keep('recorrência', arr(obj.recurring), x => ['income', 'expense'].includes(x.type) && num(x.amount) > 0 && isValidMonth(x.startMonth))
        .map(x => ({ ...x, id: cleanId(x), amount: num(x.amount), description: String(x.description || 'Recorrência').slice(0, 120),
          category: String(x.category || 'Outros'), account: String(x.account || '').trim(),
          day: Math.min(31, Math.max(1, Math.round(Number(x.day) || 1))),
          endMonth: isValidMonth(x.endMonth) && x.endMonth >= x.startMonth ? x.endMonth : '',
          active: x.active !== false,
          generated: Array.isArray(x.generated) ? [...new Set(x.generated.filter(isValidMonth))] : [] }));
      const templates = keep('modelo', arr(obj.templates), x => ['income', 'expense'].includes(x.type) && num(x.amount) > 0)
        .slice(0, 24)
        .map(x => ({ ...x, id: cleanId(x), amount: num(x.amount),
          name: String(x.name || x.description || 'Modelo').slice(0, 60),
          description: String(x.description || x.name || 'Modelo').slice(0, 120),
          category: String(x.category || 'Outros'), account: String(x.account || '').trim(),
          status: x.status === 'pending' ? 'pending' : 'paid' }));
      const budgets = {};
      if (obj.budgets && typeof obj.budgets === 'object' && !Array.isArray(obj.budgets)) {
        Object.entries(obj.budgets).forEach(([k, v]) => { const n = num(v); if (n > 0) budgets[String(k)] = n; });
      }
      // Rollover opcional por categoria (Fase 3.4): { categoria: { since: 'YYYY-MM' } }.
      // 'since' é o mês em que foi ligado: a sobra só rola a partir dele, para
      // ligar hoje não inventar sobra de meses em que o orçamento nem existia.
      const budgetRollover = {};
      if (obj.budgetRollover && typeof obj.budgetRollover === 'object' && !Array.isArray(obj.budgetRollover)) {
        Object.entries(obj.budgetRollover).forEach(([k, v]) => {
          if (v === true) budgetRollover[String(k)] = { since: '' };
          else if (v && typeof v === 'object' && !Array.isArray(v)) {
            budgetRollover[String(k)] = { since: isValidMonth(v.since) ? v.since : '' };
          }
        });
      }
      // Contas legadas/formas de pagamento apontam para uma conta real, sem criar conta fantasma.
      const preferred = accounts.some(a => a.name === 'Conta corrente') ? 'Conta corrente' : accounts[0].name;
      const legacy = ['Cartão de crédito', 'Pix', 'Débito', 'Transferência'];
      const fix = k => x => {
        if (!x[k]) { if (k === 'account') x[k] = preferred; return; }
        if (accounts.some(a => a.name === x[k])) return;
        if (legacy.includes(x[k])) x[k] = preferred;
        else accounts.push({ name: x[k], opening: 0 });
      };
      tx.forEach(fix('account')); tx.forEach(fix('toAccount')); recurring.forEach(fix('account')); templates.forEach(fix('account'));
      // Meta ligada a conta que não existe (removida/renomeada fora do app) perde
      // o vínculo, nunca cria conta fantasma nem some com o valor guardado.
      goals.forEach(g => { if (g.reserveAccount && !accounts.some(a => a.name === g.reserveAccount)) g.reserveAccount = ''; });
      const meta = {};
      if (obj.meta && typeof obj.meta === 'object') {
        if (typeof obj.meta.updatedAt === 'string') meta.updatedAt = obj.meta.updatedAt;
        if (typeof obj.meta.lastBackupAt === 'string') meta.lastBackupAt = obj.meta.lastBackupAt;
        if (typeof obj.meta.userName === 'string') meta.userName = obj.meta.userName.trim().slice(0, 60);
        if (obj.meta.categoryRules && typeof obj.meta.categoryRules === 'object') meta.categoryRules = obj.meta.categoryRules;
        if (Array.isArray(obj.meta.importBatches)) meta.importBatches = obj.meta.importBatches.slice(-50);
        if (Number.isSafeInteger(Number(obj.meta.revision)) && Number(obj.meta.revision) >= 0) meta.revision = Number(obj.meta.revision);
        if (['indexeddb', 'localstorage'].includes(obj.meta.storagePrimary)) meta.storagePrimary = obj.meta.storagePrimary;
      }
      if (quarantine.length) meta.quarantine = quarantine.slice(-200);
      return { dropped: quarantine.length - before, data: { tx, goals, cards, purchases, recurring, templates, budgets, budgetRollover, accounts, meta, schema: SCHEMA } };
    }

    return { validateBackup, normalizeData };
  }
  root.AureonBackup = Object.freeze({ create });
})(typeof window !== 'undefined' ? window : globalThis);
