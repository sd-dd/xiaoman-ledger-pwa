/* ==========================================================================
   小满账本 — app.js
   状态、路由、弹窗、事件与导入导出。
   ========================================================================== */
(function () {
  'use strict';
  const X = window.XM;
  const V = window.XV;
  const {
    esc, uid, round2, todayISO, currentMonth, addMonths, monthOf, monthLabel,
    catById, accById, expCats, incCats, catsFor, totalsOf, totalBudget, catBudget,
    money, dateCN, ACCOUNT_TYPES, ACCOUNT_COLORS, ACCOUNT_ICONS, COLORS, CAT_ICONS,
  } = X;

  /* ---------- state ---------- */
  let state = X.getState();
  const ui = {
    view: 'dashboard', month: currentMonth(),
    txnType: 'all', txnAccount: 'all', txnCategory: 'all', txnQuery: '',
    editingTxnId: null, txnDraft: null, editingAccountId: null, accountDraft: null,
    categoryDraft: null, pendingConfirm: null, pendingImport: null, pendingWechat: null, amountEdit: null,
    periodMode: 'month', day: null, periodPicker: null,
  };
  function commit() { state = X.getState(); X.saveState(); }
  function replaceState(next) { state = next; X.setState(state); X.saveState(); }
  window.XM = Object.assign(window.XM, {
    commit, replaceState,
    getAppState: () => state,
    setMonth, go,
  });

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------- toast ---------- */
  function toast(msg, type = 'ok') {
    const root = $('#toastRoot'); const el = document.createElement('div');
    el.className = `toast ${type === 'err' ? 'err' : ''}`;
    el.innerHTML = `<svg><use href="#${type === 'err' ? 'i-close' : 'i-check'}"></use></svg><span>${esc(msg)}</span>`;
    root.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2400);
  }

  /* ---------- modal ---------- */
  function modalShell(title, sub, body, foot, opts = {}) {
    return `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#i-close"></use></svg></button></div>
      ${body}${foot || ''}</div>`;
  }
  function openModal(html, opts = {}) {
    const root = $('#modalRoot'); root.innerHTML = html; root.hidden = false; document.body.style.overflow = 'hidden';
    setTimeout(() => { const el = opts.focus ? $(opts.focus, root) : root.querySelector('input:not([type=hidden]), select, textarea, button'); try { el && el.focus({ preventScroll: true }); } catch (e) {} }, 50);
  }
  function closeModal() {
    const root = $('#modalRoot'); root.hidden = true; root.innerHTML = ''; document.body.style.overflow = '';
    ui.editingTxnId = null; ui.txnDraft = null; ui.editingAccountId = null; ui.accountDraft = null;
    ui.categoryDraft = null; ui.pendingConfirm = null; ui.pendingImport = null; ui.pendingWechat = null; ui.periodPicker = null;
  }
  function confirmDialog({ title, message, confirmText = '确认', cancelText = '再想想', danger = false, action }) {
    ui.pendingConfirm = action;
    const foot = `<div class="modal-foot"><div class="right"><button type="button" class="btn ghost" data-action="close-modal">${esc(cancelText)}</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-action="confirm-yes">${esc(confirmText)}</button></div></div>`;
    openModal(modalShell(title, '', `<div class="modal-body"><div class="confirm-body">${message}</div></div>`, foot), { focus: '.modal-foot .btn.primary, .modal-foot .btn.danger' });
  }

  /* ---------- router ---------- */
  const VIEW_META = {
    dashboard: { eyebrow: 'OVERVIEW · 总览', title: '把日子记清楚' },
    transactions: { eyebrow: 'LEDGER · 流水', title: '每一笔，都有迹可循' },
    reports: { eyebrow: 'REPORTS · 统计', title: '看看钱都去了哪里' },
    budgets: { eyebrow: 'BUDGET · 预算', title: '花得从容，留得下来' },
    accounts: { eyebrow: 'ACCOUNTS · 账户', title: '我的小金库' },
    settings: { eyebrow: 'SETTINGS · 设置', title: '账本设置' },
  };
  const MONTH_VIEWS = new Set(['dashboard', 'transactions', 'reports', 'budgets']);

  function render() {
    if (!VIEW_META[ui.view]) ui.view = 'dashboard';
    const meta = VIEW_META[ui.view];
    $('#pageEyebrow').textContent = meta.eyebrow;
    $('#pageTitle').textContent = meta.title;
    $$('.nav-item[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === ui.view));
    $('#monthSwitcher').style.display = MONTH_VIEWS.has(ui.view) ? '' : 'none';
    const pmNow = periodModeNow();
    $('#monthLabel').textContent = periodLabelNow();
    const nowBtn = $('#periodNowBtn');
    if (nowBtn) nowBtn.textContent = pmNow === 'year' ? '今年' : pmNow === 'day' ? '今天' : '本月';
    const prevBtn = $('[data-action="month-prev"]'); const nextBtn = $('[data-action="month-next"]');
    if (prevBtn) prevBtn.setAttribute('aria-label', pmNow === 'year' ? '上一年' : pmNow === 'day' ? '前一天' : '上个月');
    if (nextBtn) nextBtn.setAttribute('aria-label', pmNow === 'year' ? '下一年' : pmNow === 'day' ? '后一天' : '下个月');
    const msw = $('#monthSwitcher'); if (msw) msw.classList.toggle('long-label', pmNow !== 'month');
    $('#demoBanner').hidden = !state.meta.demo;
    const root = $('#viewRoot');
    let html = '';
    switch (ui.view) {
      case 'dashboard': html = V.renderDashboard(ui); break;
      case 'transactions': html = V.renderTransactions(ui); break;
      case 'reports': html = V.renderReports(ui); break;
      case 'budgets': html = V.renderBudgets(ui); break;
      case 'accounts': html = V.renderAccounts(ui); break;
      case 'settings': html = V.renderSettings(ui); break;
    }
    root.innerHTML = html;
    root.style.animation = 'none'; void root.offsetWidth; root.style.animation = '';
    if (ui.view === 'transactions') { const s = $('#txnSearch'); if (s) s.value = ui.txnQuery; }
  }
  function go(view) {
    if (ui.amountEdit) cancelQuickAmount();
    if (!VIEW_META[view]) return;
    if (view !== 'transactions' && ui.periodMode !== 'month') {
      if (ui.periodMode === 'day' && ui.day) ui.month = ui.day.slice(0, 7);
      ui.periodMode = 'month'; ui.day = null;
    }
    ui.view = view; render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function setMonth(ym) {
    if (!/^\d{4}-\d{2}$/.test(ym || '')) return;
    if (ui.amountEdit) cancelQuickAmount();
    ui.month = ym; ui.periodMode = 'month'; ui.day = null; render();
  }

  /* ======================================================================
     PERIOD NAVIGATION — 流水 can be browsed by year / month / day
     ====================================================================== */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function addDaysISO(iso, delta) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }
  function periodModeNow() { return (ui.view === 'transactions' && ui.periodMode) ? ui.periodMode : 'month'; }
  function periodLabelNow() {
    const mode = periodModeNow();
    if (mode === 'year') return `${ui.month.slice(0, 4)}年`;
    if (mode === 'day') {
      const p = (ui.day || todayISO()).split('-').map(Number);
      return `${p[0]}年${p[1]}月${p[2]}日`;
    }
    return monthLabel(ui.month);
  }
  function shiftPeriod(delta) {
    if (ui.amountEdit) cancelQuickAmount();
    const mode = periodModeNow();
    if (mode === 'year') {
      const y = Number(ui.month.slice(0, 4)) + delta;
      if (y < 1970 || y > 2100) return;
      ui.month = `${y}-${ui.month.slice(5, 7)}`; render();
    } else if (mode === 'day') {
      const d = addDaysISO(ui.day || todayISO(), delta);
      ui.day = d; ui.month = d.slice(0, 7); render();
    } else setMonth(addMonths(ui.month, delta));
  }
  function periodNow() {
    if (ui.amountEdit) cancelQuickAmount();
    const mode = periodModeNow();
    if (mode === 'year') { ui.month = currentMonth(); render(); }
    else if (mode === 'day') { const t = todayISO(); ui.day = t; ui.month = t.slice(0, 7); render(); }
    else setMonth(currentMonth());
  }
  function anchorDayForPeriod() {
    const today = todayISO();
    if (ui.periodMode === 'day' && ui.day) return ui.day;
    if (today.slice(0, 7) === ui.month) return today;
    const dates = state.transactions
      .filter((t) => t.date.slice(0, 4) === ui.month.slice(0, 4))
      .map((t) => t.date).sort();
    return dates.length ? dates[dates.length - 1] : `${ui.month}-01`;
  }

  function openPeriodPicker() {
    if (ui.amountEdit) cancelQuickAmount();
    const allow = ui.view === 'transactions';
    const y = Number(ui.month.slice(0, 4)), m = Number(ui.month.slice(5, 7));
    const anchorDay = anchorDayForPeriod();
    ui.periodPicker = {
      mode: allow ? (ui.periodMode || 'month') : 'month',
      year: y, month: m, day: anchorDay, listStart: y - 5,
    };
    renderPeriodPicker();
  }

  function setPeriodTab(mode) {
    const pp = ui.periodPicker; if (!pp) return;
    if (mode === 'day') {
      const p = (pp.day || todayISO()).split('-').map(Number);
      pp.year = p[0]; pp.month = p[1];
    }
    if (mode === 'year') pp.listStart = pp.year - 5;
    pp.mode = mode;
    renderPeriodPicker();
  }
  function periodYearRange(dir) {
    const pp = ui.periodPicker; if (!pp) return;
    pp.listStart = Math.max(1970, Math.min(2100, pp.listStart + dir * 12));
    renderPeriodPicker();
  }
  function periodCalShift(unit, dir) {
    const pp = ui.periodPicker; if (!pp) return;
    if (unit === 'year') {
      pp.year = Math.max(1970, Math.min(2100, pp.year + dir));
    } else {
      let y = pp.year, m = pp.month + dir;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      if (y < 1970 || y > 2100) return;
      pp.year = y; pp.month = m;
    }
    renderPeriodPicker();
  }
  function applyPeriod(mode, val) {
    if (mode === 'year') {
      const y = Number(val);
      if (!Number.isFinite(y)) return;
      ui.periodMode = 'year'; ui.month = `${y}-${ui.month.slice(5, 7)}`;
    } else if (mode === 'day') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(val || '')) return;
      ui.periodMode = 'day'; ui.day = val; ui.month = val.slice(0, 7);
    } else {
      if (!/^\d{4}-\d{2}$/.test(val || '')) return;
      ui.periodMode = 'month'; ui.month = val; ui.day = null;
    }
    closeModal(); render();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* ignore */ }
  }
  function periodGotoToday() {
    closeModal();
    if (ui.view === 'transactions') {
      const t = todayISO(); ui.periodMode = 'day'; ui.day = t; ui.month = t.slice(0, 7); render();
    } else {
      ui.periodMode = 'month'; ui.day = null; ui.month = currentMonth(); render();
    }
  }

  function renderPeriodPicker() {
    const pp = ui.periodPicker; if (!pp) return;
    const allow = ui.view === 'transactions';
    const tabs = allow
      ? `<div class="period-tabs" role="tablist" aria-label="查看粒度">${[['year', '按年'], ['month', '按月'], ['day', '按日']].map(([m, l]) => `<button type="button" role="tab" aria-selected="${pp.mode === m}" class="period-tab${pp.mode === m ? ' active' : ''}" data-action="period-tab" data-mode="${m}">${l}</button>`).join('')}</div>`
      : `<div class="period-hintline"><svg><use href="#i-calendar"></use></svg><span>当前页面按月查看；要按年、按日看流水，请到「流水」页。</span></div>`;
    let content = '';
    if (pp.mode === 'year') {
      const curYear = Number(ui.month.slice(0, 4));
      const activeYear = periodModeNow() === 'year' ? curYear : null;
      const years = [];
      for (let y = pp.listStart; y < pp.listStart + 12; y++) years.push(y);
      content = `<div class="pp-navrow"><button type="button" class="pp-arrow" data-action="period-year-range" data-dir="-1" aria-label="更早的年份">‹</button><b class="pp-title">${pp.listStart} — ${pp.listStart + 11} 年</b><button type="button" class="pp-arrow" data-action="period-year-range" data-dir="1" aria-label="更晚的年份">›</button></div>
        <div class="pp-yeargrid">${years.map((y) => `<button type="button" class="pp-year${activeYear === y ? ' selected' : ''}" data-action="period-pick-year" data-year="${y}">${y}<small>年</small></button>`).join('')}</div>
        <p class="pp-note">选一年，查看这一年的全部流水与收支合计。</p>`;
    } else if (pp.mode === 'month') {
      const activeMonth = periodModeNow() === 'month' ? ui.month : null;
      const cells = Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => {
        const val = `${pp.year}-${pad2(mm)}`;
        return `<button type="button" class="pp-month${activeMonth === val ? ' selected' : ''}" data-action="period-pick-month" data-year="${pp.year}" data-month="${mm}">${mm}<small>月</small></button>`;
      }).join('');
      content = `<div class="pp-navrow"><button type="button" class="pp-arrow" data-action="period-cal-shift" data-unit="year" data-dir="-1" aria-label="上一年">‹</button><b class="pp-title">${pp.year} 年</b><button type="button" class="pp-arrow" data-action="period-cal-shift" data-unit="year" data-dir="1" aria-label="下一年">›</button></div>
        <div class="pp-monthgrid">${cells}</div>
        <p class="pp-note">选一个月，查看这个月的全部流水与收支合计。</p>`;
    } else {
      const y = pp.year, m = pp.month;
      const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
      const days = new Date(y, m, 0).getDate();
      const today = todayISO();
      const curDate = periodModeNow() === 'day' ? ui.day : null;
      const cells = [];
      for (let i = 0; i < offset; i++) cells.push('<span class="qa-cal-empty" aria-hidden="true"></span>');
      for (let d = 1; d <= days; d++) {
        const ds = `${y}-${pad2(m)}-${pad2(d)}`;
        const cls = ['qa-cal-day', ds === curDate ? 'selected' : '', ds === today ? 'today' : ''].filter(Boolean).join(' ');
        cells.push(`<button type="button" class="${cls}" data-action="period-pick-day" data-date="${ds}" aria-label="${y}年${m}月${d}日${ds === curDate ? '（已选）' : ''}">${d}</button>`);
      }
      while (cells.length < 42) cells.push('<span class="qa-cal-empty" aria-hidden="true"></span>');
      content = `<div class="pp-navrow"><button type="button" class="pp-arrow" data-action="period-cal-shift" data-unit="month" data-dir="-1" aria-label="上个月">‹</button><b class="pp-title">${y} 年 ${m} 月</b><button type="button" class="pp-arrow" data-action="period-cal-shift" data-unit="month" data-dir="1" aria-label="下个月">›</button></div>
        <div class="qa-cal-week pp-cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
        <div class="qa-cal-grid pp-cal-grid">${cells.join('')}</div>
        <p class="pp-note">选一天，只看这一天的流水；点箭头可切换月份。</p>`;
    }
    const body = `<div class="modal-body pp-body">${tabs}${content}</div>`;
    const foot = `<div class="modal-foot"><button type="button" class="text-btn dark" data-action="period-goto-today">回到今天</button><div class="right"><button type="button" class="btn ghost" data-action="close-modal">取消</button></div></div>`;
    openModal(modalShell('选择时间范围', allow ? '流水可以按年、按月、按日查看' : '「概览 / 统计 / 预算」按月查看', body, foot), {});
  }

  function refreshTransactions() {
    const list = V.filteredTxns(ui);
    const wrap = $('#txnListWrap'); const sum = $('#txnSummary');
    if (wrap) wrap.innerHTML = V.txnGroupsHTML(list, ui);
    if (sum) sum.innerHTML = V.txnSummaryHTML(list);
  }

  /* ======================================================================
     QUICK AMOUNT EDIT — tap an amount; use + / - and adjust the date too
     ====================================================================== */
  const QUICK_MAX = 99999999;
  const MAX_TERM_DIGITS = 8;

  function evaluateQuickExpr(expr) {
    const s = String(expr == null ? '' : expr).trim();
    if (!s || s === '.') return { error: '请输入大于 0 的金额' };
    if (/[+\-]$/.test(s)) return { error: '请把算式写完整' };
    if (!/^\d+(\.\d{0,2})?([+\-]\d+(\.\d{0,2})?)*$/.test(s)) return { error: '请输入正确的金额或算式' };
    const tokens = s.split(/([+\-])/);
    let cents = 0, sign = 1;
    for (const tok of tokens) {
      if (tok === '+') { sign = 1; continue; }
      if (tok === '-') { sign = -1; continue; }
      const c = Math.round(Number(tok) * 100);
      if (!Number.isFinite(c)) return { error: '请输入正确的金额或算式' };
      cents += sign * c;
    }
    if (cents <= 0) return { error: '计算结果需大于 0，请检查' };
    if (cents > QUICK_MAX * 100) return { error: '金额有点大，请检查一下' };
    return { amount: cents / 100 };
  }

  function revealQuickRow(id, smooth = true) {
    const row = Array.from(document.querySelectorAll('.txn-item')).find((el) => el.dataset.id === id);
    if (row) {
      const sheet = document.querySelector('.qa-sheet');
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const rr = row.getBoundingClientRect();
      // Centre the row in the free area ABOVE the bottom sheet, not in the full viewport.
      const freeBottom = sheet ? Math.max(0, Math.min(vh, sheet.getBoundingClientRect().top - 12)) : vh;
      const targetY = freeBottom / 2;
      const delta = (rr.top + rr.height / 2) - targetY;
      if (Math.abs(delta) > 6) {
        try { window.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' }); }
        catch (e) { window.scrollBy(0, delta); }
      }
    }
    return row;
  }

  function startQuickAmount(id) {
    const t = state.transactions.find((x) => x.id === id); if (!t) return;
    if (ui.amountEdit && ui.amountEdit.id === id) return;
    ui.amountEdit = {
      id, value: String(t.amount), original: t.amount, fresh: true,
      date: t.date, origDate: t.date, dateOpen: false, calMonth: t.date.slice(0, 7),
    };
    document.body.classList.add('quick-editing');
    refreshTransactions();
    renderQuickAmount();
    requestAnimationFrame(() => {
      revealQuickRow(id);
      const inp = $('#quickAmountInput');
      if (inp) { try { inp.focus({ preventScroll: true }); inp.select && inp.select(); } catch (e) { /* ignore */ } }
    });
  }

  function updateQuickCalc() {
    const ed = ui.amountEdit; const el = $('#qaCalc');
    if (!ed || !el) return;
    const v = String(ed.value || '');
    if (!/[+\-]/.test(v)) { el.textContent = ''; el.className = 'qa-calc'; return; }
    if (/[+\-]$/.test(v)) { el.textContent = '继续输入…'; el.className = 'qa-calc pending'; return; }
    const ev = evaluateQuickExpr(v);
    if (ev.error) { el.textContent = ev.error; el.className = 'qa-calc err'; }
    else { el.textContent = '= ' + money(ev.amount); el.className = 'qa-calc ok'; }
  }

  function quickDatePanelHTML(ed) {
    const parts = String(ed.calMonth || ed.date).split('-').map(Number);
    const y = parts[0], m = parts[1];
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(y, m, 0).getDate();
    const today = todayISO();
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push('<span class="qa-cal-empty" aria-hidden="true"></span>');
    for (let d = 1; d <= days; d++) {
      const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cls = ['qa-cal-day', ds === ed.date ? 'selected' : '', ds === today ? 'today' : ''].filter(Boolean).join(' ');
      cells.push(`<button type="button" class="${cls}" data-action="quick-date-pick" data-date="${ds}" aria-label="${y}年${m}月${d}日${ds === ed.date ? '（已选）' : ''}">${d}</button>`);
    }
    while (cells.length < 42) cells.push('<span class="qa-cal-empty" aria-hidden="true"></span>');
    return `<div class="qa-datepanel">
      <div class="qa-datebar"><div class="qa-dateselected">已选 <b>${esc(ed.date.replace(/-/g, '/'))}</b><span> · 选好后回到键盘点「完成」一起保存</span></div></div>
      <div class="qa-cal-navrow">
        <button type="button" class="qa-cal-nav" data-action="quick-cal-prev" aria-label="上个月">‹</button>
        <b class="qa-cal-title">${y} 年 ${m} 月</b>
        <button type="button" class="qa-cal-nav" data-action="quick-cal-next" aria-label="下个月">›</button>
      </div>
      <div class="qa-cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
      <div class="qa-cal-grid">${cells.join('')}</div>
      <div class="qa-date-actions"><button type="button" class="qa-cal-back" data-action="quick-date-back">‹ 返回键盘</button><button type="button" class="qa-cal-today" data-action="quick-date-today">回到今天</button></div>
    </div>`;
  }

  function renderQuickAmount() {
    const ed = ui.amountEdit; const root = $('#quickAmountRoot');
    if (!root) return;
    if (!ed) { root.innerHTML = ''; return; }
    const t = state.transactions.find((x) => x.id === ed.id);
    if (!t) { root.innerHTML = ''; return; }
    let c, title;
    if (t.type === 'transfer') {
      c = { name: '转账', icon: '⇄' }; title = t.note || '账户转账';
    } else {
      c = catById(t.categoryId) || { name: '未分类', icon: '🧾' }; title = t.note || c.name;
    }
    const dateChanged = ed.date !== t.date;
    const keys = [
      ['7', '7', ''], ['8', '8', ''], ['9', '9', ''], ['date', '', ' qa-date' + (dateChanged ? ' changed' : '')],
      ['4', '4', ''], ['5', '5', ''], ['6', '6', ''], ['+', '+', ' qa-op'],
      ['1', '1', ''], ['2', '2', ''], ['3', '3', ''], ['-', '-', ' qa-op'],
      ['.', '.', ' qa-dot'], ['0', '0', ''], ['back', '⌫', ' qa-fn qa-back'], ['done', '完成', ' qa-done'],
    ];
    const keyHTML = keys.map(([key, label, extra]) => {
      if (key === 'date') return `<button type="button" class="qa-key qa-date${dateChanged ? ' changed' : ''}" data-action="quick-date-open" aria-label="调整日期，当前 ${esc(ed.date)}" title="点这里调整日期">${esc(ed.date.replace(/-/g, '/'))}</button>`;
      const aria = key === 'back' ? '退格' : key === 'done' ? '完成并保存' : key === '+' ? '加' : key === '-' ? '减' : '输入 ' + label;
      return `<button type="button" class="qa-key${extra}" data-action="quick-key" data-key="${key}" aria-label="${aria}">${label}</button>`;
    }).join('');
    const calcHTML = ed.dateOpen ? quickDatePanelHTML(ed) : `<p class="qa-note">直接输入新金额或算式（如 20.4+5），点「完成」保存；日期可按右上角调整。</p>
        <div class="qa-keys" role="group" aria-label="金额与算式键盘">${keyHTML}</div>`;
    root.innerHTML = `<div class="qa-layer">
      <div class="qa-backdrop" data-action="quick-amount-cancel" aria-hidden="true"></div>
      <section class="qa-sheet${ed.dateOpen ? ' date-open' : ''}" role="dialog" aria-modal="true" aria-label="快捷修改金额与日期">
        <div class="qa-head">
          <div class="qa-who"><span class="qa-kicker">${ed.dateOpen ? '调整日期' : '快捷改金额'}</span><div class="qa-title"><b>${esc(title)}</b><span>${esc(c.name)} · ${esc(dateCN(ed.date))}</span></div></div>
          <div class="qa-head-actions">${ed.dateOpen ? '' : '<button type="button" class="qa-mini" data-action="quick-key" data-key="clear">清空</button>'}<button type="button" class="qa-cancel" data-action="quick-amount-cancel">取消</button></div>
        </div>
        ${calcHTML}
        ${ed.dateOpen ? '' : `<div class="qa-foot"><span>原金额 ${money(t.amount)}${dateChanged ? ' · 原日期 ' + esc(t.date.replace(/-/g, '/')) : ''}</span><span class="qa-foot-right"><span id="qaCalc" class="qa-calc"></span><span class="qa-kbd">键盘：数字 / + - · Enter 完成 · Esc 取消</span></span></div>`}
      </section>
    </div>`;
    updateQuickCalc();
  }

  function quickAmountKey(key) {
    const ed = ui.amountEdit; if (!ed || ed.dateOpen) return;
    if (key === 'done') { confirmQuickAmount(); return; }
    let v = String(ed.value || '');
    const fresh = !!ed.fresh;
    if (key === 'clear') {
      v = ''; ed.fresh = false;
    } else if (key === 'back') {
      v = fresh ? '' : v.slice(0, -1); ed.fresh = false;
    } else if (key === '+' || key === '-') {
      if (fresh) { ed.fresh = false; if (!v) return; }
      if (!v) return;
      if (/[+\-]$/.test(v)) v = v.slice(0, -1) + key;
      else if (v.endsWith('.')) v = v.slice(0, -1) + key;
      else v = v + key;
    } else {
      if (fresh) { v = ''; ed.fresh = false; }
      const m = v.match(/(\d*(?:\.\d*)?)$/);
      let term = m ? m[1] : ''; const prefix = v.slice(0, v.length - term.length);
      if (key === '.') {
        if (term.includes('.')) return;
        term = term === '' ? '0.' : term + '.';
      } else if (key === '00') {
        if (term.includes('.')) {
          const dec = term.split('.')[1] || '';
          if (dec.length >= 2) return;
          term += '0';
        } else if (term === '' || term === '0') { term = '0'; }
        else if (term.length + 2 <= MAX_TERM_DIGITS) term += '00';
        else return;
      } else if (/^\d$/.test(key)) {
        if (term.includes('.')) {
          if ((term.split('.')[1] || '').length >= 2) return;
          term += key;
        } else if (term === '0' || term === '') { term = key; }
        else if (term.length >= MAX_TERM_DIGITS) return;
        else term += key;
      } else return;
      v = prefix + term;
    }
    ed.value = v;
    const inp = $('#quickAmountInput'); if (inp) inp.value = v;
    updateQuickCalc();
    const sheet = $('.qa-sheet'); if (sheet) { sheet.classList.remove('qa-bump'); void sheet.offsetWidth; sheet.classList.add('qa-bump'); }
  }

  function openQuickDate() {
    const ed = ui.amountEdit; if (!ed) return;
    ed.dateOpen = true; ed.calMonth = (ed.date || todayISO()).slice(0, 7);
    renderQuickAmount();
    requestAnimationFrame(() => revealQuickRow(ed.id));
  }
  function closeQuickDate() {
    const ed = ui.amountEdit; if (!ed) return;
    ed.dateOpen = false; renderQuickAmount();
    const inp = $('#quickAmountInput'); if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function quickDatePick(ds) {
    const ed = ui.amountEdit; if (!ed || !/^\d{4}-\d{2}-\d{2}$/.test(ds || '')) return;
    ed.date = ds; ed.dateOpen = false;
    renderQuickAmount();
    revealQuickRow(ed.id);
    const inp = $('#quickAmountInput'); if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function quickCalShift(delta) {
    const ed = ui.amountEdit; if (!ed) return;
    const p = String(ed.calMonth || ed.date).split('-').map(Number);
    const d = new Date(p[0], p[1] - 1 + delta, 1);
    ed.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    renderQuickAmount();
  }
  function quickDateToday() {
    const ed = ui.amountEdit; if (!ed) return;
    ed.date = todayISO(); ed.calMonth = ed.date.slice(0, 7); ed.dateOpen = false;
    renderQuickAmount(); revealQuickRow(ed.id);
  }

  function cancelQuickAmount() {
    if (!ui.amountEdit) return;
    const id = ui.amountEdit.id;
    ui.amountEdit = null;
    document.body.classList.remove('quick-editing');
    const root = $('#quickAmountRoot'); if (root) root.innerHTML = '';
    refreshTransactions();
    const row = Array.from(document.querySelectorAll('.txn-item')).find((el) => el.dataset.id === id);
    const btn = row && row.querySelector('.quick-amt');
    if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  function confirmQuickAmount() {
    const ed = ui.amountEdit; if (!ed) return;
    if (ed.dateOpen) { closeQuickDate(); return; }
    const ev = evaluateQuickExpr(ed.value);
    if (ev.error) {
      toast(ev.error, 'err');
      const s = $('.qa-sheet'); if (s) { s.classList.remove('qa-shake'); void s.offsetWidth; s.classList.add('qa-shake'); }
      return;
    }
    const amount = ev.amount;
    const t = state.transactions.find((x) => x.id === ed.id);
    const id = ed.id;
    if (!t) { cancelQuickAmount(); return; }
    const newDate = /^\d{4}-\d{2}-\d{2}$/.test(ed.date || '') ? ed.date : t.date;
    const hadOperator = /[+\-]/.test(ed.value);
    const amountChanged = t.amount !== amount;
    const dateChanged = t.date !== newDate;
    ui.amountEdit = null;
    document.body.classList.remove('quick-editing');
    const root = $('#quickAmountRoot'); if (root) root.innerHTML = '';
    if (!amountChanged && !dateChanged) { refreshTransactions(); toast(hadOperator ? '金额没有变化' : '金额没有变化'); return; }
    t.amount = amount;
    t.date = newDate;
    commit();
    const mode = periodModeNow();
    const oldYear = ui.month.slice(0, 4); const oldDay = ui.day;
    const monthChanged = monthOf(newDate) !== ui.month;
    ui.month = monthOf(newDate);
    if (mode === 'day') ui.day = newDate;
    let needFull = false;
    if (mode === 'month') needFull = monthChanged;
    else if (mode === 'year') needFull = newDate.slice(0, 4) !== oldYear;
    else if (mode === 'day') needFull = newDate !== oldDay || monthChanged;
    if (needFull) render(); else refreshTransactions();
    const row = Array.from(document.querySelectorAll('.txn-item')).find((el) => el.dataset.id === id);
    if (row) { row.classList.add('amount-saved'); setTimeout(() => row.classList.remove('amount-saved'), 1100); }
    if (dateChanged || hadOperator) toast(`已保存：${money(amount)} · ${dateCN(newDate)}`);
    else toast(`金额已改为 ${money(amount)}`);
  }

  /* ======================================================================
     TRANSACTION MODAL
     ====================================================================== */
  function defaultTxnDraft(type = 'expense') {
    const cats = catsFor(type);
    return { type, amount: '', date: todayISO(), accountId: state.accounts[0]?.id || '', toAccountId: state.accounts.find((a) => a.id !== state.accounts[0]?.id)?.id || '', categoryId: cats[0]?.id || '', note: '' };
  }
  function openTxnModal(id = null) {
    if (ui.amountEdit) cancelQuickAmount();
    if (id) {
      const t = state.transactions.find((x) => x.id === id); if (!t) return;
      ui.editingTxnId = id;
      ui.txnDraft = { type: t.type, amount: String(t.amount), date: t.date, accountId: t.accountId, toAccountId: t.toAccountId || state.accounts.find((a) => a.id !== t.accountId)?.id || '', categoryId: t.categoryId || '', note: t.note || '' };
    } else { ui.editingTxnId = null; ui.txnDraft = defaultTxnDraft('expense'); }
    renderTxnModal();
  }
  function syncTxnDraft() {
    const d = ui.txnDraft; if (!d) return;
    const amt = $('#txnAmount'), date = $('#txnDate'), acc = $('#txnAccount'), to = $('#txnToAccount'), note = $('#txnNote'), cat = $('#txnCategory');
    if (amt) d.amount = amt.value; if (date) d.date = date.value || todayISO(); if (acc) d.accountId = acc.value;
    if (to) d.toAccountId = to.value; if (note) d.note = note.value; if (cat) d.categoryId = cat.value;
  }
  function renderTxnModal() {
    const d = ui.txnDraft; const editing = !!ui.editingTxnId; const cats = catsFor(d.type);
    if (d.type !== 'transfer' && !cats.some((c) => c.id === d.categoryId)) d.categoryId = cats[0]?.id || '';
    if (d.type === 'transfer' && d.accountId === d.toAccountId) d.toAccountId = state.accounts.find((a) => a.id !== d.accountId)?.id || d.toAccountId;
    const typeTabs = `<div class="type-switch" role="tablist">${[['expense', '支出', 'i-up'], ['income', '收入', 'i-down'], ['transfer', '转账', 'i-arrow']].map(([v, l, ic]) => `<button type="button" data-type="${v}" class="${d.type === v ? 'active' : ''}" data-action="txn-switch-type"><svg><use href="#${ic}"></use></svg>${l}</button>`).join('')}</div>`;
    let catField = '';
    if (d.type !== 'transfer') {
      catField = `<div class="cat-picker-label">分类</div><input type="hidden" id="txnCategory" value="${esc(d.categoryId)}"><div class="cat-picker">${cats.map((c) => `<button type="button" class="cat-option ${d.categoryId === c.id ? 'active' : ''}" data-action="pick-category" data-id="${esc(c.id)}" style="--c:${c.color}"><span class="emoji" style="background:${X.hexToSoft(c.color)}">${esc(c.icon)}</span><span>${esc(c.name)}</span></button>`).join('')}</div>`;
    } else {
      catField = `<div class="form-grid"><div class="field"><label for="txnAccount">转出账户</label><select id="txnAccount">${state.accounts.map((a) => `<option value="${esc(a.id)}" ${d.accountId === a.id ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('')}</select></div><div class="field"><label for="txnToAccount">转入账户</label><select id="txnToAccount">${state.accounts.map((a) => `<option value="${esc(a.id)}" ${d.toAccountId === a.id ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('')}</select></div></div>`;
    }
    const body = `<form id="txnForm" autocomplete="off" novalidate>
      <div class="modal-body">
        ${typeTabs}
        <div class="amount-field"><span>¥</span><input id="txnAmount" type="number" inputmode="decimal" step="0.01" min="0.01" max="99999999" placeholder="0.00" value="${esc(d.amount)}" aria-label="金额"></div>
        ${d.type === 'transfer' ? '' : `<div class="form-grid"><div class="field full"><label for="txnAccount">账户</label><select id="txnAccount">${state.accounts.map((a) => `<option value="${esc(a.id)}" ${d.accountId === a.id ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('')}</select></div></div>`}
        ${catField}
        <div class="form-grid"><div class="field"><label for="txnDate">日期</label><input class="input" type="date" id="txnDate" value="${esc(d.date)}"></div><div class="field"><label for="txnNote">备注</label><input class="input" id="txnNote" maxlength="60" placeholder="写点什么…" value="${esc(d.note)}"></div></div>
        <div class="form-error" id="txnError"></div>
      </div>
      <div class="modal-foot"><button type="button" class="text-btn dark" data-action="close-modal">取消</button><div class="right"><button type="submit" class="btn primary">${editing ? '保存修改' : '保存这笔'}</button></div></div>
    </form>`;
    const title = editing ? '编辑这笔流水' : (d.type === 'transfer' ? '记一笔转账' : '记一笔');
    openModal(modalShell(title, editing ? '改好后保存即可' : (d.type === 'transfer' ? '从哪个账户转到哪个账户' : '慢慢来，记清楚就好'), body), { focus: '#txnAmount' });
    const amount = $('#txnAmount');
    if (amount) { setTimeout(() => { try { amount.focus(); amount.select && amount.select(); } catch (e) {} }, 60); }
  }
  function saveTxnFromForm() {
    const d = ui.txnDraft; if (!d) return; syncTxnDraft();
    const err = (m) => { const e = $('#txnError'); if (e) e.textContent = m; };
    const amount = round2(Number(String(d.amount).replace(',', '.')));
    if (!Number.isFinite(amount) || amount <= 0) return err('请输入大于 0 的金额');
    if (amount > 99999999) return err('金额有点大，请检查一下');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return err('请选择日期');
    if (d.type === 'transfer') {
      if (!d.accountId || !d.toAccountId) return err('请选择转出和转入账户');
      if (d.accountId === d.toAccountId) return err('转出和转入账户不能是同一个');
    } else if (!d.accountId || !d.categoryId || !catById(d.categoryId)) return err('请选择账户和分类');
    const base = { type: d.type, amount, date: d.date, accountId: d.accountId, categoryId: d.type === 'transfer' ? null : d.categoryId, toAccountId: d.type === 'transfer' ? d.toAccountId : null, note: (d.note || '').trim().slice(0, 60) };
    let startedFresh = false;
    if (ui.editingTxnId) {
      const i = state.transactions.findIndex((t) => t.id === ui.editingTxnId); if (i < 0) return err('找不到这笔流水');
      state.transactions[i] = { ...state.transactions[i], ...base }; toast('流水已更新');
    } else {
      if (state.meta.demo) {
        // 示例数据只是体验用的：第一次记下真实流水时，自动清空示例并开始自己的账本。
        replaceState(X.blankState());
        startedFresh = true;
      }
      state.transactions.unshift({ id: uid('txn'), ...base, createdAt: new Date().toISOString() });
      toast(startedFresh ? '示例已清空，第一笔已记下' : (base.type === 'transfer' ? '转账已记下' : '记好了，又清楚了一笔'));
    }
    commit();
    const pm = periodModeNow();
    ui.month = monthOf(base.date);
    if (pm === 'day') ui.day = base.date;
    closeModal(); render();
  }

  /* ======================================================================
     ACCOUNT MODAL
     ====================================================================== */
  function openAccountModal(id = null) {
    ui.editingAccountId = id || null;
    const a = id ? accById(id) : null;
    ui.accountDraft = a ? { ...a } : { name: '', type: 'bank', icon: '🏦', color: ACCOUNT_COLORS[0].color, soft: ACCOUNT_COLORS[0].soft, initial: '' };
    renderAccountModal();
  }
  function renderAccountModal() {
    const d = ui.accountDraft; const editing = !!ui.editingAccountId;
    const body = `<form id="accountForm" autocomplete="off" novalidate><div class="modal-body">
      <div class="form-grid"><div class="field full"><label for="acctName">账户名称</label><input class="input" id="acctName" maxlength="16" placeholder="例如：工资卡" value="${esc(d.name)}"></div>
      <div class="field"><label for="acctType">账户类型</label><select id="acctType">${Object.entries(ACCOUNT_TYPES).map(([k, v]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label for="acctInitial">期初余额（¥）</label><input class="input" id="acctInitial" type="number" step="0.01" placeholder="0.00" value="${esc(d.initial === '' ? '' : d.initial)}"></div>
      <div class="field full"><label>图标</label><div class="cat-picker" style="grid-template-columns:repeat(8,1fr);margin-bottom:0">${ACCOUNT_ICONS.map((ic) => `<button type="button" class="cat-option ${d.icon === ic ? 'active' : ''}" data-action="pick-account-icon" data-value="${ic}" style="--c:${d.color}"><span class="emoji">${ic}</span></button>`).join('')}</div></div>
      <div class="field full"><label>颜色</label><div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:3px">${ACCOUNT_COLORS.map((c) => `<button type="button" data-action="pick-account-color" data-color="${c.color}" aria-label="选择颜色" style="width:25px;height:25px;border-radius:50%;border:${d.color === c.color ? '2px solid var(--pine)' : '2px solid transparent'};background:${c.color};box-shadow:0 0 0 2px var(--surface) inset;cursor:pointer"></button>`).join('')}</div></div></div>
      <div class="form-error" id="accountError"></div></div>
      <div class="modal-foot"><button type="button" class="text-btn dark" data-action="close-modal">取消</button><div class="right">${editing ? `<button type="button" class="btn ghost" data-action="delete-account" data-id="${esc(ui.editingAccountId)}" style="color:var(--expense)">删除账户</button>` : ''}<button type="submit" class="btn primary">${editing ? '保存修改' : '添加账户'}</button></div></div></form>`;
    openModal(modalShell(editing ? '编辑账户' : '添加账户', '账户余额 = 期初 + 收入 − 支出 ± 转账', body), { focus: '#acctName' });
  }
  function syncAccountDraft() {
    const d = ui.accountDraft; if (!d) return;
    const n = $('#acctName'), t = $('#acctType'), i = $('#acctInitial');
    if (n) d.name = n.value.trim(); if (t) d.type = t.value; if (i) d.initial = i.value;
  }
  function saveAccountFromForm() {
    const d = ui.accountDraft; syncAccountDraft(); const err = (m) => { const e = $('#accountError'); if (e) e.textContent = m; };
    if (!d.name) return err('给账户起个名字吧');
    if (state.accounts.some((a) => a.name === d.name && a.id !== ui.editingAccountId)) return err('已经有同名账户了');
    const initial = round2(Number(d.initial) || 0);
    const c = ACCOUNT_COLORS.find((x) => x.color === d.color) || ACCOUNT_COLORS[0];
    if (ui.editingAccountId) {
      const a = accById(ui.editingAccountId); if (!a) return err('找不到账户');
      Object.assign(a, { name: d.name, type: d.type, icon: d.icon, color: c.color, soft: c.soft, initial }); toast('账户已更新');
    } else {
      state.accounts.push({ id: uid('acc'), name: d.name, type: d.type, icon: d.icon, color: c.color, soft: c.soft, initial }); toast('新账户已添加');
    }
    commit(); closeModal(); render();
  }

  /* ======================================================================
     BUDGET MODAL
     ====================================================================== */
  function openBudgetModal() {
    const body = `<form id="budgetForm" autocomplete="off" novalidate><div class="modal-body">
      <div class="budget-form-row budget-total-row"><div class="nm"><span>💰</span><b>本月总预算</b></div><input id="budgetTotalInput" type="number" step="1" min="0" placeholder="0" value="${totalBudget() || ''}"></div>
      <div style="max-height:340px;overflow:auto;padding-right:2px">${expCats().map((c) => `<div class="budget-form-row"><div class="nm"><span>${esc(c.icon)}</span>${esc(c.name)}</div><input class="budget-cat-input" data-id="${esc(c.id)}" type="number" step="1" min="0" placeholder="不设" value="${catBudget(c.id) || ''}"></div>`).join('')}</div>
      <div class="form-error" id="budgetError"></div></div><div class="modal-foot"><button type="button" class="text-btn dark" data-action="close-modal">取消</button><div class="right"><button type="submit" class="btn primary">保存预算</button></div></div></form>`;
    openModal(modalShell('调整本月预算', '预算是对自己的温柔提醒，不是约束', body), { focus: '#budgetTotalInput' });
  }
  function saveBudgetFromForm() {
    const total = Math.max(0, round2(Number($('#budgetTotalInput').value) || 0));
    const cats = {};
    $$('.budget-cat-input').forEach((el) => { const v = round2(Number(el.value) || 0); if (v > 0) cats[el.dataset.id] = v; });
    const sum = Object.values(cats).reduce((a, b) => a + b, 0);
    if (total > 0 && sum > total + 0.01) { const e = $('#budgetError'); if (e) e.textContent = `分类预算合计 ${money(sum)} 已超过总预算 ${money(total)}，请调整一下。`; return; }
    state.budgets = { total, categories: cats }; commit(); closeModal(); toast('预算已保存'); render();
  }

  /* ======================================================================
     CATEGORY MODAL
     ====================================================================== */
  function openCategoryModal(type = 'expense') { ui.categoryDraft = { type: type === 'income' ? 'income' : 'expense', name: '', icon: type === 'income' ? '✨' : '🍜', color: COLORS[0] }; renderCategoryModal(); }
  function renderCategoryModal() {
    const d = ui.categoryDraft;
    const body = `<form id="categoryForm" autocomplete="off" novalidate><div class="modal-body">
      <div class="type-switch" style="grid-template-columns:1fr 1fr">${[['expense', '支出分类'], ['income', '收入分类']].map(([v, l]) => `<button type="button" class="${d.type === v ? 'active' : ''}" data-action="category-switch-type" data-type="${v}">${l}</button>`).join('')}</div>
      <div class="form-grid"><div class="field"><label for="catName">分类名称</label><input class="input" id="catName" maxlength="8" placeholder="例如：宠物" value="${esc(d.name)}"></div><div class="field"><label>已选图标</label><div class="input" style="display:flex;align-items:center;height:40px">${esc(d.icon)} <span class="muted small" style="margin-left:8px">点下面的图标更换</span></div></div></div>
      <div class="cat-picker-label">图标</div><div class="cat-picker" style="grid-template-columns:repeat(10,1fr);max-height:180px;overflow:auto">${CAT_ICONS.map((ic) => `<button type="button" class="cat-option ${d.icon === ic ? 'active' : ''}" data-action="pick-category-icon" data-value="${ic}" style="--c:${d.color}"><span class="emoji">${ic}</span></button>`).join('')}</div>
      <div class="cat-picker-label">颜色</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${COLORS.map((c) => `<button type="button" data-action="pick-category-color" data-color="${c}" aria-label="选择颜色" style="width:25px;height:25px;border-radius:50%;border:${d.color === c ? '2px solid var(--pine)' : '2px solid transparent'};background:${c};box-shadow:0 0 0 2px var(--surface) inset;cursor:pointer"></button>`).join('')}</div>
      <div class="form-error" id="categoryError"></div></div><div class="modal-foot"><button type="button" class="text-btn dark" data-action="close-modal">取消</button><div class="right"><button type="submit" class="btn primary">添加分类</button></div></div></form>`;
    openModal(modalShell('新增分类', '给日常的花销一个更贴切的名字', body), { focus: '#catName' });
  }
  function saveCategoryFromForm() {
    const d = ui.categoryDraft; const n = $('#catName'); if (n) d.name = n.value.trim(); const err = (m) => { const e = $('#categoryError'); if (e) e.textContent = m; };
    if (!d.name) return err('给分类起个名字吧');
    if (state.categories.some((c) => c.type === d.type && c.name === d.name)) return err('这个分类已经存在了');
    state.categories.push({ id: uid('cat'), name: d.name, icon: d.icon, color: d.color, type: d.type });
    commit(); closeModal(); toast('新分类已添加'); render();
  }

  /* ======================================================================
     EXPORT / IMPORT
     ====================================================================== */
  function download(filename, content, mime = 'application/json') {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function exportJSON() {
    download(`小满账本-备份-${todayISO()}.json`, JSON.stringify({ app: 'xiaoman-ledger', version: X.APP_VERSION, exportedAt: new Date().toISOString(), state }, null, 2));
    toast('备份文件已导出');
  }
  function exportCSV() {
    const rows = [...state.transactions].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));
    const lines = [['日期', '类型', '分类', '账户', '目标账户', '金额', '备注'].map(X.csvCell).join(',')];
    for (const t of rows) {
      const c = catById(t.categoryId); const a = accById(t.accountId); const b = accById(t.toAccountId);
      lines.push([t.date, t.type === 'income' ? '收入' : t.type === 'transfer' ? '转账' : '支出', c?.name || (t.type === 'transfer' ? '转账' : '未分类'), a?.name || '', b?.name || '', t.amount.toFixed(2), t.note || ''].map(X.csvCell).join(','));
    }
    download(`小满账本-流水-${todayISO()}.csv`, '\ufeff' + lines.join('\r\n'), 'text/csv');
    toast(`已导出 ${rows.length} 笔流水`);
  }
  function handleJsonFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result); const normalized = X.normalizeState(parsed.state || parsed);
        ui.pendingImport = normalized;
        confirmDialog({ title: '导入账本备份', message: `即将用这个备份替换当前账本：<b>${normalized.transactions.length}</b> 笔流水、<b>${normalized.accounts.length}</b> 个账户。当前账本会被覆盖，建议先导出备份。`, confirmText: '替换并导入', danger: true, action: () => {
          replaceState(normalized); ui.view = 'dashboard'; closeModal(); render(); toast('备份已导入');
        } });
      } catch (e) { console.error(e); toast('这个 JSON 不是小满账本的备份文件', 'err'); }
    };
    reader.readAsText(file, 'utf-8');
  }
  function handleCsvFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = X.parseCSV(String(reader.result).replace(/^\ufeff/, ''));
        if (rows.length < 2) throw new Error('empty');
        const header = rows[0].map((s) => s.trim());
        const idx = (name, fallback) => { const i = header.indexOf(name); return i >= 0 ? i : fallback; };
        const iDate = idx('日期', 0), iType = idx('类型', 1), iCat = idx('分类', 2), iAcc = idx('账户', 3), iTo = idx('目标账户', 4), iAmt = idx('金额', 5), iNote = idx('备注', 6);
        let added = 0, skipped = 0; const newTxns = []; const wasDemo = state.meta.demo; const next = wasDemo ? X.blankState() : JSON.parse(JSON.stringify(state));
        const ensureAcc = (name) => { name = (name || '').trim(); if (!name) return next.accounts[0]?.id || ''; let a = next.accounts.find((x) => x.name === name); if (!a) { const c = ACCOUNT_COLORS[next.accounts.length % ACCOUNT_COLORS.length]; a = { id: uid('acc'), name, type: 'other', icon: '💳', color: c.color, soft: c.soft, initial: 0 }; next.accounts.push(a); } return a.id; };
        const ensureCat = (name, t) => { name = (name || '').trim(); if (!name) return t === 'expense' ? (next.categories.find((c) => c.type === 'expense' && c.name === '其他')?.id || next.categories.find((c) => c.type === 'expense')?.id) : (next.categories.find((c) => c.type === 'income' && c.name === '其他')?.id || next.categories.find((c) => c.type === 'income')?.id); let c = next.categories.find((x) => x.type === t && x.name === name); if (!c) { c = { id: uid('cat'), name, icon: t === 'income' ? '✨' : '📦', color: COLORS[next.categories.length % COLORS.length], type: t }; next.categories.push(c); } return c.id; };
        for (let r = 1; r < rows.length; r++) {
          const row = rows[r]; const date = (row[iDate] || '').trim(); const typeRaw = (row[iType] || '').trim();
          const type = /收入/.test(typeRaw) ? 'income' : /转账/.test(typeRaw) ? 'transfer' : 'expense';
          const amt = round2(Number(String(row[iAmt] || '').replace(/[¥,\s]/g, '')));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amt) || amt <= 0) { skipped++; continue; }
          const accountId = ensureAcc(row[iAcc]); const note = (row[iNote] || '').trim().slice(0, 60);
          if (type === 'transfer') {
            const toName = (row[iTo] || '').trim(); if (!toName) { skipped++; continue; }
            const toAccountId = ensureAcc(toName); if (toAccountId === accountId) { skipped++; continue; }
            newTxns.push({ id: uid('txn'), type, amount: amt, date, accountId, categoryId: null, toAccountId, note: note || '导入的转账', createdAt: new Date().toISOString() });
          } else {
            newTxns.push({ id: uid('txn'), type, amount: amt, date, accountId, categoryId: ensureCat(row[iCat], type), toAccountId: null, note, createdAt: new Date().toISOString() });
          }
          added++;
        }
        if (!added) { toast('没有可导入的有效行，请确认是导出的 CSV 格式', 'err'); return; }
        confirmDialog({ title: '导入流水 CSV', message: `${wasDemo ? '当前为示例数据，将先清空示例，再' : ''}识别到 <b>${added}</b> 笔流水，将<b>追加</b>到账本${skipped ? `（另有 ${skipped} 行无效已跳过）` : ''}。`, confirmText: wasDemo ? '清空示例并导入' : '追加导入', action: () => {
    next.transactions.push(...newTxns); next.meta.demo = false; replaceState(next); ui.view = 'transactions'; ui.periodMode = 'month'; ui.day = null; ui.month = newTxns[0]?.date.slice(0, 7) || ui.month; closeModal(); render(); toast(`已导入 ${added} 笔流水`);
        } });
      } catch (e) { console.error(e); toast('CSV 解析失败，请检查文件格式', 'err'); }
    };
    reader.readAsText(file, 'utf-8');
  }

  /* ======================================================================
     WECHAT PAY BILL IMPORT
     ====================================================================== */
  function readFileBuffer(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('文件读取失败'));
      r.readAsArrayBuffer(file);
    });
  }
  function decodeBillBuffer(buf) {
    let text = '';
    try { text = new TextDecoder('utf-8').decode(buf); } catch (e) { text = ''; }
    if (!text.trim() || text.includes('\ufffd')) {
      try { const g = new TextDecoder('gb18030').decode(buf); if (g && g.trim()) text = g; } catch (e) { /* ignore */ }
    }
    return text.replace(/^\ufeff/, '');
  }
  async function handleWechatFile(file) {
    try {
      const buf = await readFileBuffer(file);
      const text = decodeBillBuffer(buf);
      if (!text || text.trim().length < 20) throw new Error('这个文件是空的');
      const working = state.meta.demo ? X.blankState() : state;
      const res = window.XWechat.parse(text, working);
      res.demo = !!state.meta.demo;
      if (!res.items.length) {
        toast(res.stat.duplicate ? '这份账单里的交易都已经导入过了，没有新记录' : '没有识别到可导入的微信收支（可能只有中性交易，或不是个人对账 CSV）', 'err');
        return;
      }
      ui.pendingWechat = res;
      showWechatPreview(res);
    } catch (e) {
      console.error(e);
      toast(e && e.message ? e.message : '微信账单解析失败', 'err');
    }
  }
  function showWechatPreview(res) {
    const stat = res.stat;
    const skipped = stat.neutral + stat.duplicate + stat.failed + stat.invalid;
    const sample = res.items.slice(0, 4);
    const chips = (arr) => arr.map((x) => `<span class="cat-chip" style="cursor:default">${esc(x.name)} <b style="margin-left:2px;color:var(--ink)">${x.count}</b></span>`).join('');
    const box = (label, value, color) => `<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:12px;padding:10px 11px"><div style="font-size:11px;color:var(--muted)">${label}</div><div style="font-family:var(--serif);font-size:21px;font-weight:700;line-height:1.3;color:${color || 'var(--ink)'}">${value}</div></div>`;
    const rows = sample.map((it) => {
      const amt = it.type === 'expense' ? `−${money(it.amount)}` : `+${money(it.amount)}`;
      return `<div class="recent-row"><span class="cat-ic" style="background:#f2eee5">${esc(it._catIcon)}</span><div class="recent-info"><b>${esc(it.note)}</b><small>${esc(dateCN(it.date))} · ${esc(it._catName)} · ${esc(it._accName)}</small></div><div class="recent-amt" style="${it.type === 'income' ? 'color:var(--income)' : ''}">${amt}</div></div>`;
    }).join('');
    const body = `<div class="modal-body">
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px">
        ${box('可导入', res.items.length + ' 笔')}
        ${box('支出', money(stat.expense ? res.items.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0) : 0), 'var(--expense)')}
        ${box('收入', money(stat.income ? res.items.filter((x) => x.type === 'income').reduce((s, x) => s + x.amount, 0) : 0), 'var(--income)')}
        ${box('跳过', skipped + ' 行', 'var(--muted)')}
      </div>
      ${res.demo ? '<div class="form-error" style="color:#946a23;background:#fbf3df;border:1px solid #eedebc;padding:8px 11px;border-radius:10px;margin-bottom:10px">当前是示例数据；导入后会清空示例，只保留你导入的微信账单。</div>' : ''}
      ${res.unmatched ? `<div class="form-error" style="color:#946a23">有 ${res.unmatched} 笔的支付方式没匹配到已有账户，已暂记到「微信零钱」；导入后可以在流水里逐笔改账户。</div>` : ''}
      <div class="cat-picker-label">自动分类分布</div>
      <div class="cat-manage-grid" style="margin-bottom:12px">${chips(res.categories)}</div>
      <div class="cat-picker-label">记入账户</div>
      <div class="cat-manage-grid" style="margin-bottom:12px">${chips(res.accounts)}</div>
      <div class="cat-picker-label">预览前 ${sample.length} 笔 <span style="font-weight:400">（共 ${res.items.length} 笔 · ${esc(res.from)} ～ ${esc(res.to)}）</span></div>
      <div class="recent-list">${rows}</div>
      <p class="about-text" style="margin:10px 0 0">${skipped ? `已自动跳过 ${skipped} 行（中性交易 ${stat.neutral}、重复 ${stat.duplicate}、失败/关闭 ${stat.failed}、无效 ${stat.invalid}）。` : '所有数据行都会被导入。'}导入后都可以在流水里编辑或删除。</p>
    </div>`;
    const foot = `<div class="modal-foot"><button type="button" class="text-btn dark" data-action="close-modal">取消</button><div class="right"><button type="button" class="btn primary" data-action="confirm-wechat">导入 ${res.items.length} 笔</button></div></div>`;
    openModal(modalShell('导入微信支付账单', `识别到 ${res.items.length} 笔可导入的微信收支`, body, foot, { wide: true }), { focus: '[data-action="confirm-wechat"]' });
  }
  function applyWechatImport() {
    const res = ui.pendingWechat; if (!res) return;
    if (res.demo) replaceState(X.blankState());
    const base = Date.now();
    const newTxns = res.items.map((it, i) => ({
      id: uid('txn'), type: it.type, amount: it.amount, date: it.date, accountId: it.accountId,
      categoryId: it.categoryId, toAccountId: null, note: it.note, source: 'wechat', sourceId: it.sourceId,
      createdAt: new Date(base + i).toISOString(),
    }));
    state.transactions.push(...newTxns);
    state.meta.demo = false;
    commit();
    const latestMonth = res.items.map((x) => x.date.slice(0, 7)).sort().pop() || ui.month;
    ui.view = 'transactions'; ui.periodMode = 'month'; ui.day = null; ui.month = latestMonth; ui.txnType = 'all'; ui.txnAccount = 'all'; ui.txnCategory = 'all'; ui.txnQuery = '';
    closeModal(); render(); toast(`已导入 ${newTxns.length} 笔微信账单`);
  }
  function openWechatHelp() {
    const body = `<div class="modal-body"><div class="confirm-body" style="line-height:1.95">
      <b>1. 在微信里下载个人对账账单</b><br>
      微信 → 我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → <b>用于个人对账</b> → 选择时间范围 → 填写接收邮箱 → 确认。微信支付会把账单发到邮箱（解压密码可能通过微信支付消息发送）。<br><br>
      <b>2. 解压并拿到 CSV</b><br>
      邮件附件是一个 ZIP，解压后得到 <code>微信支付账单明细_….csv</code>。在 iPhone「文件」App 里可以点按 ZIP 解压；如果加密 ZIP 在手机上不方便，先在电脑解压，再把 CSV 发到手机「文件」里。<br><br>
      <b>3. 导入</b><br>
      回到小满账本 → 设置 → 微信支付账单 → 选择 CSV。先看预览，再点「导入」。<br><br>
      <b>自动规则</b><br>
      · 「支出 / 收入」正常入账；「中性交易」（零钱通转入转出、理财、信用卡还款等）跳过；<br>
      · 支付失败 / 已关闭 / 已取消的跳过；<br>
      · 按<b>交易单号</b>去重，同一份账单重复导入不会重复记账；<br>
      · 按交易对方和商品关键词自动分类（餐饮、日用、烟酒、交通、居住、购物、娱乐、医疗、教育、人情、通讯）；<br>
      · 「零钱 / 零钱通」→ 微信零钱；如「招商银行储蓄卡(1234)」会匹配到同名的招商银行账户；匹配不到的暂记到微信零钱，可在流水里改；<br>
      · 退款会作为收入记入「其他」，原始支出仍保留（净额为 0）；<br>
      · 所有解析都在本机完成，文件内容和账单不会上传到任何服务器。<br><br>
      <span class="muted">提示：自动分类只是按关键词猜的；导入后建议在流水里扫一眼，个别改一下分类或账户即可。</span>
    </div></div><div class="modal-foot"><div class="right"><button type="button" class="btn primary" data-action="close-modal">知道了</button></div></div>`;
    openModal(modalShell('微信支付账单 · 导入说明', '一次导入，自动记账', body), { focus: '.modal-foot .btn' });
  }

  /* ======================================================================
     ACTIONS
     ====================================================================== */
  function onAction(action, el) {
    switch (action) {
      case 'add-transaction': openTxnModal(); break;
      case 'edit-transaction': if (el.dataset.id) openTxnModal(el.dataset.id); break;
      case 'quick-amount': if (el.dataset.id) startQuickAmount(el.dataset.id); break;
      case 'quick-key': quickAmountKey(el.dataset.key); break;
      case 'quick-amount-cancel': cancelQuickAmount(); break;
      case 'quick-date-open': openQuickDate(); break;
      case 'quick-date-back': closeQuickDate(); break;
      case 'quick-cal-prev': quickCalShift(-1); break;
      case 'quick-cal-next': quickCalShift(1); break;
      case 'quick-date-pick': quickDatePick(el.dataset.date); break;
      case 'quick-date-today': quickDateToday(); break;
      case 'delete-transaction': {
        const id = el.dataset.id; const t = state.transactions.find((x) => x.id === id); if (!t) break;
        confirmDialog({ title: '删除这笔流水？', message: `将删除 <b>${esc(t.note || catById(t.categoryId)?.name || '这笔记录')}</b>（${money(t.amount)}，${esc(dateCN(t.date))}）。删除后不可恢复。`, confirmText: '删除', danger: true, action: () => { state.transactions = state.transactions.filter((x) => x.id !== id); commit(); closeModal(); render(); toast('流水已删除'); } });
        break;
      }
      case 'month-prev': shiftPeriod(-1); break;
      case 'month-next': shiftPeriod(1); break;
      case 'month-today': periodNow(); break;
      case 'open-period-picker': openPeriodPicker(); break;
      case 'period-tab': setPeriodTab(el.dataset.mode); break;
      case 'period-year-range': periodYearRange(Number(el.dataset.dir)); break;
      case 'period-cal-shift': periodCalShift(el.dataset.unit, Number(el.dataset.dir)); break;
      case 'period-pick-year': applyPeriod('year', Number(el.dataset.year)); break;
      case 'period-pick-month': applyPeriod('month', `${el.dataset.year}-${String(el.dataset.month).padStart(2, '0')}`); break;
      case 'period-pick-day': applyPeriod('day', el.dataset.date); break;
      case 'period-goto-today': periodGotoToday(); break;
      case 'clear-demo': confirmDialog({ title: '清空示例数据，开始记账', message: '示例流水、示例预算和示例账户期初都会清空；分类会保留。你的真实账本将从零开始。', confirmText: '清空示例', danger: true, action: () => { replaceState(X.blankState()); closeModal(); render(); toast('示例已清空，从第一笔开始吧'); } }); break;
      case 'clear-all': confirmDialog({ title: '清空所有流水？', message: '将删除全部流水，并把账户与预算重置为空。分类保留。建议先导出备份。', confirmText: '全部清空', danger: true, action: () => { replaceState(X.blankState()); closeModal(); render(); toast('已清空'); } }); break;
      case 'load-demo': confirmDialog({ title: '载入示例数据？', message: '当前账本会被示例数据替换。如果里面有自己的记录，请先导出备份。', confirmText: '载入示例', danger: true, action: () => { replaceState(X.seedState()); ui.view = 'dashboard'; closeModal(); render(); toast('示例数据已载入'); } }); break;
      case 'export-json': exportJSON(); break;
      case 'import-json': $('#fileJson').click(); break;
      case 'export-csv': exportCSV(); break;
      case 'import-csv': $('#fileCsv').click(); break;
      case 'import-wechat': $('#fileWechat').click(); break;
      case 'wechat-help': openWechatHelp(); break;
      case 'confirm-wechat': applyWechatImport(); break;
      case 'reset-txn-filters': ui.txnType = 'all'; ui.txnAccount = 'all'; ui.txnCategory = 'all'; ui.txnQuery = ''; render(); break;
      case 'txn-type': ui.txnType = el.dataset.type || 'all'; render(); break;
      case 'edit-budgets': openBudgetModal(); break;
      case 'add-account': openAccountModal(); break;
      case 'edit-account': openAccountModal(el.dataset.id); break;
      case 'delete-account': {
        const id = el.dataset.id || ui.editingAccountId; const a = accById(id); if (!a) break;
        if (state.transactions.some((t) => t.accountId === id || t.toAccountId === id)) { toast('这个账户还有流水记录，不能直接删除', 'err'); break; }
        confirmDialog({ title: '删除账户？', message: `将删除账户 <b>${esc(a.name)}</b>（余额 ${money(X.accountBalance(id))}）。`, confirmText: '删除账户', danger: true, action: () => { state.accounts = state.accounts.filter((x) => x.id !== id); commit(); closeModal(); render(); toast('账户已删除'); } });
        break;
      }
      case 'transfer': {
        const from = el.dataset.id || state.accounts[0]?.id || '';
        ui.editingTxnId = null;
        ui.txnDraft = { type: 'transfer', amount: '', date: todayISO(), accountId: from, toAccountId: state.accounts.find((a) => a.id !== from)?.id || '', categoryId: '', note: '' };
        renderTxnModal(); break;
      }
      case 'add-category': openCategoryModal(el.dataset.type || 'expense'); break;
      case 'delete-category': {
        const id = el.dataset.id; const c = catById(id); if (!c) break;
        if (state.transactions.some((t) => t.categoryId === id)) { toast('这个分类下还有流水，不能直接删除', 'err'); break; }
        state.categories = state.categories.filter((x) => x.id !== id); delete state.budgets.categories[id]; commit(); render(); toast('分类已删除'); break;
      }
      case 'close-modal': closeModal(); break;
      case 'confirm-yes': { const fn = ui.pendingConfirm; ui.pendingConfirm = null; if (typeof fn === 'function') fn(); break; }
      case 'txn-switch-type': {
        syncTxnDraft(); ui.txnDraft.type = el.dataset.type === 'income' ? 'income' : el.dataset.type === 'transfer' ? 'transfer' : 'expense';
        const cats = catsFor(ui.txnDraft.type);
        if (!cats.some((c) => c.id === ui.txnDraft.categoryId)) ui.txnDraft.categoryId = cats[0]?.id || '';
        renderTxnModal(); break;
      }
      case 'pick-category': { const id = el.dataset.id; ui.txnDraft.categoryId = id; const h = $('#txnCategory'); if (h) h.value = id; $$('.cat-option', el.parentElement).forEach((b) => b.classList.toggle('active', b === el)); break; }
      case 'pick-account-icon': { syncAccountDraft(); ui.accountDraft.icon = el.dataset.value; renderAccountModal(); break; }
      case 'pick-account-color': { syncAccountDraft(); const c = ACCOUNT_COLORS.find((x) => x.color === el.dataset.color); if (c) { ui.accountDraft.color = c.color; ui.accountDraft.soft = c.soft; renderAccountModal(); } break; }
      case 'pick-category-icon': { const n = $('#catName'); if (n) ui.categoryDraft.name = n.value; ui.categoryDraft.icon = el.dataset.value; renderCategoryModal(); break; }
      case 'pick-category-color': { const n = $('#catName'); if (n) ui.categoryDraft.name = n.value; ui.categoryDraft.color = el.dataset.color; renderCategoryModal(); break; }
      case 'category-switch-type': { const n = $('#catName'); if (n) ui.categoryDraft.name = n.value; ui.categoryDraft.type = el.dataset.type === 'income' ? 'income' : 'expense'; renderCategoryModal(); break; }
      default: break;
    }
  }

  /* ---------- global listeners ---------- */
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('.nav-item[data-view]');
    if (nav) { go(nav.dataset.view); return; }
    const link = e.target.closest('[data-view]:not(.nav-item), [data-view-link]');
    if (link) { e.preventDefault(); go(link.dataset.view || link.dataset.viewLink || 'dashboard'); return; }
    const act = e.target.closest('[data-action]');
    if (act) { e.preventDefault(); e.stopPropagation(); onAction(act.dataset.action, act); return; }
    if (e.target.id === 'modalRoot') { closeModal(); return; }
    const item = e.target.closest('.txn-item');
    if (item) openTxnModal(item.dataset.id);
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'txnForm') saveTxnFromForm();
    else if (e.target.id === 'accountForm') saveAccountFromForm();
    else if (e.target.id === 'budgetForm') saveBudgetFromForm();
    else if (e.target.id === 'categoryForm') saveCategoryFromForm();
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'txnSearch') { ui.txnQuery = e.target.value; refreshTransactions(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'txnFilterAccount') { ui.txnAccount = t.value; refreshTransactions(); return; }
    if (t.id === 'txnFilterCategory') { ui.txnCategory = t.value; refreshTransactions(); return; }
    if (t.id === 'fileJson') { if (t.files && t.files[0]) handleJsonFile(t.files[0]); t.value = ''; return; }
    if (t.id === 'fileCsv') { if (t.files && t.files[0]) handleCsvFile(t.files[0]); t.value = ''; return; }
    if (t.id === 'fileWechat') { if (t.files && t.files[0]) handleWechatFile(t.files[0]); t.value = ''; return; }
    if (t.id === 'txnAccount' && ui.txnDraft) ui.txnDraft.accountId = t.value;
    if (t.id === 'txnToAccount' && ui.txnDraft) ui.txnDraft.toAccountId = t.value;
    if (t.id === 'txnDate' && ui.txnDraft) ui.txnDraft.date = t.value;
    if (t.id === 'txnNote' && ui.txnDraft) ui.txnDraft.note = t.value;
    if (t.id === 'acctType' && ui.accountDraft) ui.accountDraft.type = t.value;
  });
  document.addEventListener('keydown', (e) => {
    if (ui.amountEdit) {
      if (ui.amountEdit.dateOpen) {
        if (e.key === 'Escape') { e.preventDefault(); closeQuickDate(); return; }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); cancelQuickAmount(); return; }
      if (e.key === 'Enter') { e.preventDefault(); confirmQuickAmount(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); quickAmountKey('back'); return; }
      if (e.key === 'Delete') { e.preventDefault(); quickAmountKey('clear'); return; }
      if (/^\d$/.test(e.key)) { e.preventDefault(); quickAmountKey(e.key); return; }
      if (e.key === '.' || e.key === ',') { e.preventDefault(); quickAmountKey('.'); return; }
      if (e.key === '+' || e.key === '-') { e.preventDefault(); quickAmountKey(e.key); return; }
      return;
    }
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Escape') { if (!$('#modalRoot').hidden) { e.preventDefault(); closeModal(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { const f = $('#modalRoot form'); if (f) { e.preventDefault(); f.requestSubmit(); } return; }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key.toLowerCase() === 'n') { if ($('#modalRoot').hidden) { e.preventDefault(); openTxnModal(); } }
      if (e.key === '/' && ui.view === 'transactions') { e.preventDefault(); const s = $('#txnSearch'); if (s) s.focus(); }
    }
  });

  /* debug/test hook */
  window.__xiaoman = { getState: () => JSON.parse(JSON.stringify(state)), getUI: () => ({ ...ui }), openTxnModal, openAccountModal, openBudgetModal, openCategoryModal, render, go, setMonth, toast, startQuickAmount, confirmQuickAmount, cancelQuickAmount };

  /* PWA：在 https / localhost 下注册 service worker，让主屏幕图标离线也能打开 */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('service worker 注册失败（不影响记账）', err));
    });
    // 新版本 Service Worker 接管后自动刷新一次，这样手机端联网打开就会更新到最新版。
    let swRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swRefreshing) return;
      swRefreshing = true;
      setTimeout(() => { try { location.reload(); } catch (e) { /* ignore */ } }, 160);
    });
    // 从后台切回 / 从主屏幕图标回到前台时，主动向服务器检查一次新版本。
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      navigator.serviceWorker.getRegistration()
        .then((reg) => { if (reg) reg.update(); })
        .catch(() => {});
    });
  }

  /* boot */
  render();
})();
