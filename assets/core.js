/* ==========================================================================
   小满账本 — core.js
   数据模型、默认分类、示例数据、派生计算。纯逻辑，不碰 DOM。
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'xiaoman_ledger_v1';
  const APP_VERSION = 1.4;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const pad2 = (n) => String(n).padStart(2, '0');
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const absNum = (n) => Math.abs(Number(n) || 0);

  const todayDate = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayISO = () => isoOf(todayDate());
  const currentMonth = () => todayISO().slice(0, 7);
  const parseISO = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const monthOf = (iso) => String(iso).slice(0, 7);
  const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const addMonths = (ym, delta) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
  const monthLabel = (ym) => { const [y, m] = ym.split('-'); return `${y}年${Number(m)}月`; };
  const monthShort = (ym) => { const [, m] = ym.split('-'); return `${Number(m)}月`; };
  const weekCN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateCN = (iso) => { const d = parseISO(iso); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const dayHeadCN = (iso) => { const d = parseISO(iso); return `${d.getMonth() + 1}月${d.getDate()}日 · ${weekCN[d.getDay()]}`; };
  const isCurrentMonth = (ym) => ym === currentMonth();

  const nf2 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
  const money = (n) => `¥${nf2.format(Number(n) || 0)}`;
  const moneyAbs = (n) => `¥${nf2.format(Math.abs(Number(n) || 0))}`;
  const moneyShort = (n) => {
    const v = Math.abs(Number(n) || 0);
    if (v >= 10000) return `¥${(v / 10000).toFixed(v >= 100000 ? 1 : 2).replace(/\.?0+$/, '')}万`;
    if (v >= 1000) return `¥${nf0.format(v)}`;
    return `¥${nf2.format(v).replace(/\.00$/, '')}`;
  };

  const COLORS = ['#d56848', '#5b8e9f', '#c78d4a', '#8b6f5c', '#9b7bb8', '#4e8c7a', '#d97a8a', '#d8a84e', '#6f8fb5', '#8b918b', '#3d8d69', '#b06d8a'];
  const ACCOUNT_COLORS = [
    { color: '#3d8d69', soft: '#e2f1e9' }, { color: '#4f86a6', soft: '#e7f0f7' },
    { color: '#b3874d', soft: '#f5eddf' }, { color: '#9b7bb8', soft: '#f1eaf6' },
    { color: '#d56848', soft: '#fae7df' }, { color: '#6e8580', soft: '#e9efed' },
  ];
  const ACCOUNT_TYPES = { bank: '银行卡', ewallet: '电子钱包', cash: '现金', credit: '信用卡', other: '其他' };
  const ACCOUNT_ICONS = ['🏦', '💬', '💳', '💵', '🪙', '📱', '🧾', '🏠'];
  const CAT_ICONS = ['🍜', '🍚', '☕', '🍷', '🍶', '🛒', '🛍️', '🧴', '🧺', '🚇', '🚕', '⛽', '🏠', '💡', '📱', '🎮', '🎬', '🎵', '💊', '🏥', '📚', '🎓', '🎁', '🧧', '✈️', '🐱', '👕', '💼', '🏆', '🧩', '📈', '🧾', '✨', '📦'];

  const DEFAULT_EXPENSE_CATS = [
    { id: 'cat_food', name: '餐饮', icon: '🍜', color: '#d56848', type: 'expense' },
    { id: 'cat_transport', name: '交通', icon: '🚇', color: '#5b8e9f', type: 'expense' },
    { id: 'cat_shopping', name: '购物', icon: '🛍️', color: '#c78d4a', type: 'expense' },
    { id: 'cat_daily', name: '日用', icon: '🧴', color: '#7f9c8a', type: 'expense' },
    { id: 'cat_home', name: '居住', icon: '🏠', color: '#8b6f5c', type: 'expense' },
    { id: 'cat_fun', name: '娱乐', icon: '🎬', color: '#9b7bb8', type: 'expense' },
    { id: 'cat_smoke', name: '烟酒', icon: '🍷', color: '#a56a5a', type: 'expense' },
    { id: 'cat_health', name: '医疗', icon: '💊', color: '#d97a8a', type: 'expense' },
    { id: 'cat_edu', name: '教育', icon: '📚', color: '#4e8c7a', type: 'expense' },
    { id: 'cat_social', name: '人情', icon: '🎁', color: '#d8a84e', type: 'expense' },
    { id: 'cat_phone', name: '通讯', icon: '📱', color: '#6f8fb5', type: 'expense' },
    { id: 'cat_other', name: '其他', icon: '📦', color: '#8b918b', type: 'expense' },
  ];
  const DEFAULT_INCOME_CATS = [
    { id: 'inc_salary', name: '工资', icon: '💼', color: '#3d8d69', type: 'income' },
    { id: 'inc_bonus', name: '奖金', icon: '🏆', color: '#d8a84e', type: 'income' },
    { id: 'inc_part', name: '兼职', icon: '🧩', color: '#6f9b8c', type: 'income' },
    { id: 'inc_invest', name: '理财', icon: '📈', color: '#4f86a6', type: 'income' },
    { id: 'inc_back', name: '报销', icon: '🧾', color: '#c38a5b', type: 'income' },
    { id: 'inc_other', name: '其他', icon: '✨', color: '#8b918b', type: 'income' },
  ];
  const DEFAULT_ACCOUNTS = [
    { id: 'acc_wechat', name: '微信零钱', type: 'ewallet', icon: '💬', color: '#3d8d69', soft: '#e2f1e9', initial: 520 },
    { id: 'acc_alipay', name: '支付宝', type: 'ewallet', icon: '💳', color: '#4f86a6', soft: '#e7f0f7', initial: 1280 },
    { id: 'acc_bank', name: '招商银行', type: 'bank', icon: '🏦', color: '#b3874d', soft: '#f5eddf', initial: 8600 },
    { id: 'acc_cash', name: '现金', type: 'cash', icon: '💵', color: '#9b7bb8', soft: '#f1eaf6', initial: 300 },
  ];
  const DEFAULT_BUDGETS = { total: 7000, categories: { cat_food: 1500, cat_transport: 400, cat_shopping: 700, cat_home: 3000, cat_fun: 300, cat_health: 150, cat_edu: 250, cat_social: 300, cat_phone: 100, cat_other: 300 } };
  const CATEGORY_MIGRATIONS = [
    { key: 'v1.2_smoke_wine', cat: { id: 'cat_smoke', name: '烟酒', icon: '🍷', color: '#a56a5a', type: 'expense' } },
    { key: 'v1.2_daily', cat: { id: 'cat_daily', name: '日用', icon: '🧴', color: '#7f9c8a', type: 'expense' } },
  ];

  /* 给已经存在的老账本补上「烟酒」「日用」分类；不重复添加，也不影响已有流水、预算与自定义分类。 */
  function ensureCategoryMigrations(st) {
    const done = Array.isArray(st.meta.migrations) ? st.meta.migrations.slice() : [];
    for (const m of CATEGORY_MIGRATIONS) {
      if (done.includes(m.key)) continue;
      const exists = st.categories.some((c) => c.type === 'expense' && c.name === m.cat.name);
      if (!exists) st.categories.push({ ...m.cat });
      done.push(m.key);
    }
    st.meta.migrations = done;
    return st;
  }

  function blankState() {
    return {
      version: APP_VERSION,
      meta: { createdAt: new Date().toISOString(), demo: false, name: '', migrations: CATEGORY_MIGRATIONS.map((m) => m.key) },
      accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a, initial: 0 })),
      categories: [...DEFAULT_EXPENSE_CATS, ...DEFAULT_INCOME_CATS].map((c) => ({ ...c })),
      transactions: [],
      budgets: { total: 0, categories: {} },
    };
  }

  function seedState() {
    const now = todayDate();
    const ym = currentMonth();
    const prev = addMonths(ym, -1);
    const capDay = Math.max(1, now.getDate());
    const out = blankState();
    out.meta.demo = true;
    out.meta.createdAt = new Date().toISOString();
    out.accounts = DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
    out.budgets = { total: DEFAULT_BUDGETS.total, categories: { ...DEFAULT_BUDGETS.categories } };
    let seq = 0;
    const add = (type, amount, day, accountId, categoryId, note, toAccountId = null) => {
      seq += 1;
      const dd = Math.max(1, Math.min(day, capDay));
      out.transactions.push({
        id: `demo_${seq}`, type, amount: round2(amount), date: `${ym}-${pad2(dd)}`,
        accountId, categoryId: categoryId || null, note: note || '', toAccountId,
        createdAt: `${ym}-${pad2(dd)}T${pad2(9 + (seq % 9))}:${pad2((seq * 7) % 60)}:00`,
      });
    };
    const addPrev = (type, amount, day, accountId, categoryId, note, toAccountId = null) => {
      seq += 1;
      out.transactions.push({
        id: `demo_${seq}`, type, amount: round2(amount), date: `${prev}-${pad2(day)}`,
        accountId, categoryId: categoryId || null, note: note || '', toAccountId,
        createdAt: `${prev}-${pad2(day)}T10:${pad2(seq % 60)}:00`,
      });
    };

    /* ----- 本月（示例） ----- */
    add('income', 12500, 10, 'acc_bank', 'inc_salary', '十二月工资');
    add('income', 420, 15, 'acc_alipay', 'inc_back', '差旅报销');
    add('expense', 2800, 1, 'acc_bank', 'cat_home', '房租');
    add('expense', 12, 2, 'acc_wechat', 'cat_food', '早餐 · 豆浆油条');
    add('expense', 6, 3, 'acc_wechat', 'cat_transport', '地铁通勤');
    add('expense', 168.5, 4, 'acc_alipay', 'cat_shopping', '超市采购');
    add('expense', 28, 5, 'acc_wechat', 'cat_food', '午餐 · 轻食');
    add('expense', 76, 6, 'acc_alipay', 'cat_fun', '周末电影');
    add('expense', 59, 6, 'acc_bank', 'cat_phone', '手机话费');
    add('expense', 32, 7, 'acc_wechat', 'cat_food', '拿铁一杯');
    add('transfer', 800, 8, 'acc_bank', null, '转到微信零钱', 'acc_wechat');
    add('expense', 42.5, 8, 'acc_alipay', 'cat_food', '外卖 · 黄焖鸡');
    add('expense', 4, 9, 'acc_cash', 'cat_transport', '公交');
    add('expense', 126, 11, 'acc_alipay', 'cat_home', '电费');
    add('expense', 35, 12, 'acc_wechat', 'cat_food', '午餐 · 牛肉面');
    add('expense', 239, 13, 'acc_alipay', 'cat_shopping', '网购 · 夏季床品');
    add('expense', 42, 13, 'acc_cash', 'cat_health', '药店');
    add('expense', 46.8, 14, 'acc_wechat', 'cat_food', '水果');
    add('transfer', 600, 16, 'acc_bank', null, '转到支付宝', 'acc_alipay');
    add('expense', 218, 16, 'acc_alipay', 'cat_food', '朋友聚餐');
    add('expense', 38, 17, 'acc_wechat', 'cat_transport', '滴滴打车');
    add('expense', 260, 17, 'acc_alipay', 'cat_social', '给妈妈买围巾');
    add('expense', 88, 18, 'acc_alipay', 'cat_edu', '书店 · 两本新书');
    add('expense', 63.5, 19, 'acc_wechat', 'cat_food', '周末买菜');
    add('expense', 19, 19, 'acc_wechat', 'cat_food', '奶茶');
    add('expense', 56.8, 20, 'acc_alipay', 'cat_shopping', '洗护补货');
    add('expense', 15, 20, 'acc_cash', 'cat_transport', '共享单车月卡');

    /* ----- 上月（示例） ----- */
    addPrev('income', 12500, 10, 'acc_bank', 'inc_salary', '十一月工资');
    addPrev('expense', 2800, 1, 'acc_bank', 'cat_home', '房租');
    addPrev('expense', 86.5, 3, 'acc_wechat', 'cat_food', '日常三餐');
    addPrev('expense', 25, 5, 'acc_alipay', 'cat_transport', '地铁');
    addPrev('expense', 158, 8, 'acc_alipay', 'cat_shopping', '日用品');
    addPrev('expense', 320, 11, 'acc_bank', 'cat_home', '水电燃气');
    addPrev('expense', 128, 13, 'acc_wechat', 'cat_food', '朋友小聚');
    addPrev('expense', 45, 16, 'acc_cash', 'cat_health', '感冒药');
    addPrev('expense', 99, 18, 'acc_alipay', 'cat_fun', '展览门票');
    addPrev('expense', 76.4, 22, 'acc_wechat', 'cat_food', '周末火锅食材');
    addPrev('expense', 39, 26, 'acc_wechat', 'cat_food', '外卖');
    addPrev('income', 260, 28, 'acc_alipay', 'inc_part', '周末设计小单');
    addPrev('expense', 178, 29, 'acc_alipay', 'cat_shopping', '冬装');
    return out;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.transactions) || !Array.isArray(raw.accounts) || !Array.isArray(raw.categories)) {
      throw new Error('invalid ledger data');
    }
    const s = {
      version: APP_VERSION,
      meta: { createdAt: raw.meta?.createdAt || new Date().toISOString(), demo: !!raw.meta?.demo, name: String(raw.meta?.name || ''), migrations: Array.isArray(raw.meta?.migrations) ? raw.meta.migrations.slice() : [] },
      accounts: raw.accounts.filter((a) => a && a.id && a.name).map((a) => ({ id: String(a.id), name: String(a.name), type: ACCOUNT_TYPES[a.type] ? a.type : 'other', icon: a.icon || '💳', color: a.color || '#4f86a6', soft: a.soft || '#e7f0f7', initial: Number(a.initial) || 0 })),
      categories: raw.categories.filter((c) => c && c.id && c.name).map((c) => ({ id: String(c.id), name: String(c.name), icon: c.icon || '📦', color: c.color || '#8b918b', type: c.type === 'income' ? 'income' : 'expense' })),
      transactions: raw.transactions.filter((t) => t && t.id && t.type && Number.isFinite(Number(t.amount)) && /^\d{4}-\d{2}-\d{2}$/.test(String(t.date))).map((t) => ({
        id: String(t.id), type: t.type === 'income' ? 'income' : t.type === 'transfer' ? 'transfer' : 'expense',
        amount: round2(Number(t.amount)), date: String(t.date), accountId: String(t.accountId || ''),
        categoryId: t.categoryId ? String(t.categoryId) : null, note: String(t.note || '').slice(0, 120),
        toAccountId: t.toAccountId ? String(t.toAccountId) : null, createdAt: t.createdAt || `${t.date}T12:00:00`,
        source: t.source === 'wechat' ? 'wechat' : null, sourceId: t.sourceId ? String(t.sourceId) : null,
      })),
      budgets: { total: Number(raw.budgets?.total) || 0, categories: {} },
    };
    if (raw.budgets && raw.budgets.categories && typeof raw.budgets.categories === 'object') {
      for (const [k, v] of Object.entries(raw.budgets.categories)) {
        if (Number.isFinite(Number(v)) && Number(v) > 0) s.budgets.categories[String(k)] = Number(v);
      }
    }
    return ensureCategoryMigrations(s);
  }

  let state;
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = normalizeState(parsed.state || parsed);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ state })); } catch (e) { /* ignore */ }
        return state;
      }
    } catch (e) { console.warn('读取账本失败，使用示例数据', e); }
    state = seedState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ state })); } catch (e) { /* ignore */ }
    return state;
  }
  function saveState(s) {
    if (s) state = s;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, savedAt: new Date().toISOString() }));
    return state;
  }
  function getState() { return state; }
  function setState(s) { state = s; return state; }

  /* ---------- derived ---------- */
  const catById = (id) => state.categories.find((c) => c.id === id) || null;
  const accById = (id) => state.accounts.find((a) => a.id === id) || null;
  const expCats = () => state.categories.filter((c) => c.type === 'expense');
  const incCats = () => state.categories.filter((c) => c.type === 'income');
  const catsFor = (type) => type === 'income' ? incCats() : expCats();
  function txnsOfMonth(ym) { return state.transactions.filter((t) => monthOf(t.date) === ym); }
  function totalsOf(list) {
    let income = 0, expense = 0;
    for (const t of list) { if (t.type === 'income') income += t.amount; else if (t.type === 'expense') expense += t.amount; }
    return { income: round2(income), expense: round2(expense), balance: round2(income - expense) };
  }
  function totalsOfMonth(ym) { return totalsOf(txnsOfMonth(ym)); }
  function accountBalance(id) {
    const a = accById(id); if (!a) return 0;
    let bal = Number(a.initial) || 0;
    for (const t of state.transactions) {
      if (t.type === 'income' && t.accountId === id) bal += t.amount;
      else if (t.type === 'expense' && t.accountId === id) bal -= t.amount;
      else if (t.type === 'transfer') { if (t.accountId === id) bal -= t.amount; if (t.toAccountId === id) bal += t.amount; }
    }
    return round2(bal);
  }
  function totalAssets() { return round2(state.accounts.reduce((s, a) => s + accountBalance(a.id), 0)); }
  function accountFlowOfMonth(id, ym) {
    let inc = 0, exp = 0, trIn = 0, trOut = 0;
    for (const t of txnsOfMonth(ym)) {
      if (t.type === 'income' && t.accountId === id) inc += t.amount;
      else if (t.type === 'expense' && t.accountId === id) exp += t.amount;
      else if (t.type === 'transfer') { if (t.accountId === id) trOut += t.amount; if (t.toAccountId === id) trIn += t.amount; }
    }
    return { inc: round2(inc), exp: round2(exp), trIn: round2(trIn), trOut: round2(trOut) };
  }
  function categoryBreakdown(ym, type = 'expense') {
    const map = new Map();
    for (const t of txnsOfMonth(ym)) {
      if (t.type !== type) continue;
      const c = catById(t.categoryId) || { id: 'unknown', name: '未分类', icon: '❔', color: '#aaa' };
      const r = map.get(c.id) || { cat: c, amount: 0, count: 0 };
      r.amount = round2(r.amount + t.amount); r.count += 1; map.set(c.id, r);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }
  function dailySeries(ym, type = 'expense') {
    const n = daysInMonth(ym); const arr = Array.from({ length: n }, () => 0);
    for (const t of txnsOfMonth(ym)) if (t.type === type) { const d = parseISO(t.date).getDate(); arr[d - 1] = round2(arr[d - 1] + t.amount); }
    return arr;
  }
  function annualSeries(year) {
    return Array.from({ length: 12 }, (_, i) => {
      const ym = `${year}-${pad2(i + 1)}`;
      const tt = totalsOfMonth(ym); return { ym, income: tt.income, expense: tt.expense };
    });
  }
  const totalBudget = () => Number(state.budgets.total) || 0;
  const catBudget = (id) => Number(state.budgets.categories[id]) || 0;

  function hexToSoft(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#f2eee5';
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, .14)`;
  }

  function csvCell(v) { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; }
      else if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  loadState();

  window.XM = {
    STORAGE_KEY, APP_VERSION, COLORS, ACCOUNT_COLORS, ACCOUNT_TYPES, ACCOUNT_ICONS, CAT_ICONS,
    DEFAULT_EXPENSE_CATS, DEFAULT_INCOME_CATS, DEFAULT_ACCOUNTS, DEFAULT_BUDGETS,
    esc, uid, pad2, round2, clamp, absNum, todayDate, isoOf, todayISO, currentMonth, parseISO, monthOf,
    daysInMonth, addMonths, monthLabel, monthShort, weekCN, dateCN, dayHeadCN, isCurrentMonth,
    nf2, nf0, money, moneyAbs, moneyShort,
    blankState, seedState, normalizeState, loadState, saveState, getState, setState,
    catById, accById, expCats, incCats, catsFor, txnsOfMonth, totalsOf, totalsOfMonth,
    accountBalance, totalAssets, accountFlowOfMonth, categoryBreakdown, dailySeries, annualSeries,
    totalBudget, catBudget, hexToSoft, csvCell, parseCSV,
  };
})();
