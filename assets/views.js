/* ==========================================================================
   小满账本 — views.js
   各页面的纯渲染函数：输入 ui，输出 HTML 字符串。
   ========================================================================== */
(function () {
  'use strict';
  const X = window.XM;
  const {
    esc, money, moneyAbs, moneyShort, nf2, nf0, round2, clamp, absNum,
    monthLabel, monthShort, dateCN, dayHeadCN, isCurrentMonth, todayDate, todayISO, currentMonth,
    addMonths, daysInMonth, parseISO, pad2,
    catById, accById, expCats, incCats, txnsOfMonth, totalsOfMonth, accountBalance,
    totalAssets, accountFlowOfMonth, categoryBreakdown, dailySeries, annualSeries,
    totalBudget, catBudget, hexToSoft, ACCOUNT_TYPES,
  } = X;

  function catIconHTML(c, cls = 'cat-ic') {
    return `<span class="${cls}" style="background:${hexToSoft(c?.color || '#8b918b')};color:#38423c">${esc(c?.icon || '🧾')}</span>`;
  }

  /* ---------- dashboard pieces ---------- */
  function donutSVG(items, total) {
    const R = 68, C = 2 * Math.PI * R, sw = 21;
    let offset = 0;
    let out = `<svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="${R}" fill="none" stroke="#f0eadf" stroke-width="${sw}"/>`;
    for (const it of items) {
      const frac = total > 0 ? it.amount / total : 0;
      const len = Math.max(0, frac * C - 3);
      out += `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${it.cat.color}" stroke-width="${sw}" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt"><title>${esc(it.cat.name)} ${money(it.amount)} · ${(frac * 100).toFixed(1)}%</title></circle>`;
      offset += frac * C;
    }
    return out + '</svg>';
  }
  function groupedExpenseForDonut(breakdown) {
    if (breakdown.length <= 5) return breakdown;
    const top = breakdown.slice(0, 5);
    const rest = breakdown.slice(5);
    const restAmt = round2(rest.reduce((s, r) => s + r.amount, 0));
    if (restAmt > 0) top.push({ cat: { id: 'rest', name: '其他分类', icon: '📦', color: '#b7ad9c' }, amount: restAmt, count: rest.reduce((s, r) => s + r.count, 0) });
    return top;
  }
  function dailyChartSVG(ym) {
    const vals = dailySeries(ym, 'expense');
    const n = vals.length; const max = Math.max(1, ...vals);
    const W = 600, H = 200, L = 48, Rr = 8, T = 24, B = 28;
    const iw = W - L - Rr, ih = H - T - B, bw = iw / n;
    let g = '';
    for (let i = 0; i < 3; i++) {
      const y = T + ih * i / 2;
      g += `<line x1="${L}" y1="${y}" x2="${W - Rr}" y2="${y}" stroke="#eee6d8" stroke-width="1" stroke-dasharray="${i === 0 ? '0' : '3 4'}"/>`;
      if (i < 2) g += `<text x="${L - 6}" y="${y - 5}" text-anchor="end" font-size="9" fill="#a59c8b" font-family="inherit">¥${nf0.format(max * (2 - i) / 2)}</text>`;
    }
    const today = todayISO();
    let bars = '';
    for (let i = 0; i < n; i++) {
      const v = vals[i]; const h = v > 0 ? Math.max(2.5, ih * v / max) : 0;
      const x = L + i * bw + bw * 0.2; const w = Math.max(2, bw * 0.6);
      const y = T + ih - h;
      const isToday = `${ym}-${pad2(i + 1)}` === today;
      if (v > 0) bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, w / 2).toFixed(1)}" fill="${isToday ? '#dca64e' : '#d56848'}" opacity="${isToday ? 1 : 0.86}"><title>${Number(ym.slice(5))}月${i + 1}日 · ${money(v)}</title></rect>`;
      if (i === 0 || i === n - 1 || (i + 1) % 5 === 0 || isToday) {
        bars += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9" fill="${isToday ? '#a5782f' : '#a59c8b'}" font-weight="${isToday ? '700' : '400'}">${i + 1}</text>`;
      }
    }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="本月每日支出柱状图">${g}${bars}</svg>`;
  }
  function budgetRowHTML(r, spent, budget) {
    const pct = budget > 0 ? spent / budget * 100 : 0;
    const cls = pct > 100 ? 'over' : pct >= 80 ? 'warn' : '';
    return `<div class="budget-row"><div class="budget-row-top"><span class="name"><span class="emoji">${esc(r.cat.icon)}</span>${esc(r.cat.name)}</span><span class="nums"><b>${money(spent)}</b> / ${budget ? money(budget) : '未设'}</span></div><div class="pbar"><i class="${cls}" style="width:${budget ? clamp(pct, 0, 100) : 0}%"></i></div></div>`;
  }
  function recentRow(t) {
    let c, title, sub;
    if (t.type === 'transfer') {
      c = { icon: '⇄', color: '#6f84a1' };
      title = t.note || '账户转账';
      sub = `${accById(t.accountId)?.name || '—'} → ${accById(t.toAccountId)?.name || '—'}`;
    } else {
      c = catById(t.categoryId) || { icon: '🧾', color: '#8b918b', name: '未分类' };
      title = t.note || c.name;
      sub = `${c.name} · ${accById(t.accountId)?.name || '—'}`;
    }
    const amtColor = t.type === 'income' ? 'color:var(--income)' : t.type === 'transfer' ? 'color:var(--transfer)' : '';
    return `<div class="recent-row"><span class="cat-ic" style="background:${hexToSoft(c.color)}">${esc(c.icon)}</span><div class="recent-info"><b>${esc(title)}</b><small>${esc(dateCN(t.date))} · ${esc(sub)}</small></div><div class="recent-amt" style="${amtColor}">${t.type === 'expense' ? '−' : t.type === 'income' ? '+' : ''}${money(t.amount)}</div></div>`;
  }
  function heroBudget(expense, budget) {
    if (!budget) return { pct: 0, label: '还没有设置本月预算', note: '设定预算，花钱更有数', cls: '' };
    const pct = expense / budget * 100;
    const left = round2(budget - expense);
    return { pct: clamp(pct, 0, 100), label: `已用 ${pct.toFixed(0)}%`, note: left >= 0 ? `还剩 ${money(left)} 可用` : `已超支 ${money(-left)}`, cls: pct > 100 ? 'over' : pct >= 80 ? 'warn' : '' };
  }

  function renderDashboard(ui) {
    const ym = ui.month; const tt = totalsOfMonth(ym); const prevTT = totalsOfMonth(addMonths(ym, -1));
    const budget = totalBudget(); const b = heroBudget(tt.expense, budget);
    const breakdown = categoryBreakdown(ym, 'expense'); const donutItems = groupedExpenseForDonut(breakdown);
    const recent = [...txnsOfMonth(ym)].sort((a, c) => c.date.localeCompare(a.date) || (c.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6);
    const assets = totalAssets();
    const diff = round2(tt.balance - prevTT.balance);
    let subLine;
    if (prevTT.income || prevTT.expense) subLine = diff === 0 ? '和上月结余持平' : `${diff > 0 ? '比上月多存' : '比上月少存'} <b>${moneyAbs(diff)}</b>`;
    else subLine = '这个月的一笔一划，都算数';
    const budgetRows = expCats().map((c) => ({ cat: c, spent: breakdown.find((x) => x.cat.id === c.id)?.amount || 0, budget: catBudget(c.id) })).filter((r) => r.budget > 0 || r.spent > 0).sort((a, c) => (c.budget ? c.spent / c.budget : 9) - (a.budget ? a.spent / a.budget : 9)).slice(0, 4);
    const accounts = X.getState().accounts.slice(0, 4);
    const activeDays = ym === currentMonth() ? todayDate().getDate() : daysInMonth(ym);
    return `
      <div class="hero-grid">
        <section class="hero-card">
          <div class="hero-label"><svg><use href="#i-spark"></use></svg>${monthLabel(ym)} · 本月结余</div>
          <div class="hero-amount"><span class="currency">¥</span>${nf2.format(tt.balance).replace('-', '−')}</div>
          <div class="hero-sub">${subLine} · <b>${recent.length ? '记得每天看看账本' : '还没有流水'}</b></div>
          <div class="hero-chips">
            <span class="chip income"><svg><use href="#i-down"></use></svg>收入<b>${money(tt.income)}</b></span>
            <span class="chip expense"><svg><use href="#i-up"></use></svg>支出<b>${money(tt.expense)}</b></span>
            <span class="chip"><svg><use href="#i-coin"></use></svg>日均支出<b>${money(tt.expense / Math.max(1, activeDays))}</b></span>
          </div>
          <div class="hero-budget">
            <div class="hero-budget-top"><span>本月预算使用</span><span><b>${b.label}</b>${budget ? ` · 预算 ${money(budget)}` : ''}</span></div>
            <div class="track"><i class="${b.cls}" style="width:${budget ? b.pct : 0}%"></i></div>
            <div class="budget-note">${esc(b.note)} · <button class="link-btn" style="color:#f4d494;vertical-align:baseline" data-view="budgets">查看预算 →</button></div>
          </div>
        </section>
        <div class="side-stack">
          <section class="card balance-card">
            <div class="balance-head"><div><div class="balance-label">我的全部账户</div><div class="balance-total"><small>¥</small>${nf2.format(assets).replace('-', '−')}</div></div><button class="icon-btn" data-view="accounts" aria-label="管理账户" title="管理账户"><svg><use href="#i-arrow"></use></svg></button></div>
            <div class="acct-mini-list">${accounts.map((a) => `<div class="acct-mini"><span class="ic" style="background:${a.soft}">${esc(a.icon)}</span><span class="nm">${esc(a.name)}</span><span class="val">${money(accountBalance(a.id))}</span></div>`).join('') || '<div class="muted small">还没有账户</div>'}</div>
            <div class="quick-add" style="margin-top:9px"><button class="chip-btn" data-action="add-transaction"><svg style="width:13px;height:13px"><use href="#i-plus"></use></svg> 记一笔</button><button class="chip-btn" data-action="transfer">转账</button></div>
          </section>
        </div>
      </div>
      <div class="charts-grid">
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">支出构成 <small>${monthShort(ym)}</small></h2><button class="link-btn" data-view="reports">看报表 <svg><use href="#i-arrow"></use></svg></button></div>
          ${breakdown.length ? `<div class="donut-layout"><div class="donut-box">${donutSVG(donutItems, tt.expense)}<div class="donut-center"><small>本月支出</small><b>${moneyShort(tt.expense)}</b></div></div><div class="donut-legend">${donutItems.map((it) => `<div class="legend-row"><i class="legend-dot" style="background:${it.cat.color}"></i><span class="legend-name">${esc(it.cat.icon)} ${esc(it.cat.name)}</span><span class="legend-val">${moneyShort(it.amount)}</span><span class="legend-pct">${((it.amount / Math.max(1, tt.expense)) * 100).toFixed(0)}%</span></div>`).join('')}</div></div>` : `<div class="empty-state" style="padding:26px 10px"><div class="empty-ic"><svg><use href="#i-leaf"></use></svg></div><h3>还没有支出</h3><p>记下第一笔，支出构成就会出现在这里。</p><button class="btn ghost sm" data-action="add-transaction">记一笔</button></div>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">每日支出 <small>${monthShort(ym)}</small></h2><div class="legend-inline"><span><i style="background:#d56848"></i>支出</span><span><i style="background:#dca64e"></i>今天</span></div></div>
          ${tt.expense ? `<div class="daily-chart-wrap">${dailyChartSVG(ym)}</div>
          <div class="chart-foot"><span>日均 ${money(tt.expense / daysInMonth(ym))}</span><span>最高一天 ${money(Math.max(...dailySeries(ym, 'expense')))}</span></div>` : `<div class="empty-state" style="padding:24px 10px"><div class="empty-ic"><svg><use href="#i-chart"></use></svg></div><h3>这个月还没有支出</h3><p>记下第一笔支出，每天的起伏就会出现在这里。</p><button class="btn ghost sm" data-action="add-transaction">记一笔</button></div>`}
        </section>
      </div>
      <div class="bottom-grid">
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">最近流水 <small>${recent.length ? '最近的几笔' : ''}</small></h2><button class="link-btn" data-view="transactions">全部流水 <svg><use href="#i-arrow"></use></svg></button></div>
          ${recent.length ? `<div class="recent-list">${recent.map(recentRow).join('')}</div>` : `<div class="empty-state" style="padding:26px 10px"><div class="empty-ic"><svg><use href="#i-list"></use></svg></div><h3>账本还是空的</h3><p>从一杯咖啡开始，把今天记下来。</p><button class="btn primary sm" data-action="add-transaction"><svg><use href="#i-plus"></use></svg>记一笔</button></div>`}
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">预算进度</h2><button class="link-btn" data-action="edit-budgets">调整预算 <svg><use href="#i-edit"></use></svg></button></div>
          ${budgetRows.length ? `<div class="budget-list">${budgetRows.map((r) => budgetRowHTML(r, r.spent, r.budget)).join('')}</div>` : `<div class="empty-state" style="padding:26px 10px"><div class="empty-ic"><svg><use href="#i-target"></use></svg></div><h3>还没设预算</h3><p>给吃饭、交通、购物定个上限，花钱更有底。</p><button class="btn ghost sm" data-action="edit-budgets">设置预算</button></div>`}
        </section>
      </div>`;
  }

  /* ---------- transactions ---------- */
  function filteredTxns(ui) {
    const q = (ui.txnQuery || '').trim().toLowerCase();
    const pm = ui.periodMode || 'month';
    return X.getState().transactions.filter((t) => {
      if (pm === 'year') { if (t.date.slice(0, 4) !== ui.month.slice(0, 4)) return false; }
      else if (pm === 'day') { if (t.date !== (ui.day || '')) return false; }
      else if (X.monthOf(t.date) !== ui.month) return false;
      if (ui.txnType !== 'all' && t.type !== ui.txnType) return false;
      if (ui.txnAccount !== 'all' && t.accountId !== ui.txnAccount && t.toAccountId !== ui.txnAccount) return false;
      if (ui.txnCategory !== 'all') {
        if (ui.txnCategory === '__none__') { if (t.categoryId) return false; }
        else if (t.categoryId !== ui.txnCategory) return false;
      }
      if (q) {
        const c = catById(t.categoryId); const a = accById(t.accountId), b = accById(t.toAccountId);
        const hay = `${t.note || ''} ${c?.name || ''} ${a?.name || ''} ${b?.name || ''} ${t.type === 'income' ? '收入' : t.type === 'transfer' ? '转账' : '支出'}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  function txnItemHTML(t, ui) {
    let c, title, meta;
    if (t.type === 'transfer') {
      c = { icon: '⇄', color: '#6f84a1' };
      title = t.note || '账户转账';
      meta = `<span class="tag transfer">转账</span> ${esc(accById(t.accountId)?.name || '—')} → ${esc(accById(t.toAccountId)?.name || '—')}`;
    } else {
      c = catById(t.categoryId) || { icon: '🧾', color: '#8b918b', name: '未分类' };
      title = t.note || c.name;
      meta = `<span>${esc(c.name)}</span><span>·</span><span>${esc(accById(t.accountId)?.name || '—')}</span>`;
    }
    const amtCls = t.type === 'expense' ? 'expense' : t.type === 'income' ? 'income' : 'transfer';
    const editingAmt = !!(ui && ui.amountEdit && ui.amountEdit.id === t.id);
    let amt;
    if (editingAmt) {
      amt = `<input id="quickAmountInput" class="quick-amount-input ${amtCls}" type="text" inputmode="none" autocomplete="off" spellcheck="false" value="${esc(ui.amountEdit.value)}" aria-label="修改金额（快捷）">`;
    } else {
      const sign = t.type === 'expense' ? '−' : t.type === 'income' ? '+' : '';
      const typeName = t.type === 'expense' ? '支出' : t.type === 'income' ? '收入' : '转账';
      amt = `<button type="button" class="txn-amt quick-amt ${amtCls}" data-action="quick-amount" data-id="${esc(t.id)}" title="点金额快速改数" aria-label="${esc(typeName)} ${money(t.amount)} 元，点击快速修改">${sign}${money(t.amount)}<svg class="amt-pen" aria-hidden="true"><use href="#i-edit"></use></svg></button>`;
    }
    return `<div class="txn-item${editingAmt ? ' editing-amount' : ''}" data-action="edit-transaction" data-id="${esc(t.id)}" tabindex="0" role="button" aria-label="编辑 ${esc(title)}">
      ${catIconHTML(c)}<div class="txn-main"><b>${esc(title)}</b><div class="txn-meta">${meta}</div></div>
      <div class="txn-right">${amt}<div class="row-actions"><button class="icon-btn" data-action="edit-transaction" data-id="${esc(t.id)}" title="编辑" aria-label="编辑"><svg><use href="#i-edit"></use></svg></button><button class="icon-btn del" data-action="delete-transaction" data-id="${esc(t.id)}" title="删除" aria-label="删除"><svg><use href="#i-trash"></use></svg></button></div></div></div>`;
  }
  function txnGroupsHTML(list, ui) {
    if (!list.length) {
      const filtered = ui.txnType !== 'all' || ui.txnAccount !== 'all' || ui.txnCategory !== 'all' || (ui.txnQuery || '').trim();
      const periodName = ui.periodMode === 'year' ? '这一年' : ui.periodMode === 'day' ? '这一天' : '这个月';
      return `<div class="card"><div class="empty-state"><div class="empty-ic"><svg><use href="#i-${filtered ? 'search' : 'list'}"></use></svg></div><h3>${filtered ? '没有找到匹配的流水' : `${periodName}还没有流水`}</h3><p>${filtered ? '换个关键词或清空筛选试试。' : '从一杯咖啡开始，把今天记下来。'}</p>${filtered ? '<button class="btn ghost sm" data-action="reset-txn-filters">清空筛选</button>' : '<button class="btn primary sm" data-action="add-transaction"><svg><use href="#i-plus"></use></svg>记一笔</button>'}</div></div>`;
    }
    const groups = new Map();
    for (const t of list) { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); }
    return `<div class="txn-groups">${[...groups.entries()].map(([date, items]) => {
      let exp = 0, inc = 0; items.forEach((t) => { if (t.type === 'expense') exp += t.amount; else if (t.type === 'income') inc += t.amount; });
      return `<section class="card txn-group"><div class="txn-day-head"><span><b>${esc(dayHeadCN(date))}</b></span><span>${inc ? `收入 ${money(inc)}` : ''}${inc && exp ? ' · ' : ''}${exp ? `支出 ${money(exp)}` : ''}${!inc && !exp ? '仅转账' : ''}</span></div>${items.map((t) => txnItemHTML(t, ui)).join('')}</section>`;
    }).join('')}</div>`;
  }
  function txnSummaryHTML(list) {
    const tt = X.totalsOf(list);
    return `<span>共 <b>${list.length}</b> 笔</span><span>收入 <b class="pos">${money(tt.income)}</b></span><span>支出 <b class="neg">${money(tt.expense)}</b></span><span>结余 <b>${money(tt.balance)}</b></span>`;
  }
  function renderTransactions(ui) {
    const list = filteredTxns(ui);
    const catOptions = [...expCats(), ...incCats()];
    return `
      <div class="txn-top"><div class="txn-summary" id="txnSummary">${txnSummaryHTML(list)}</div>
        <div class="segmented" id="txnQuickType">${[['all', '全部'], ['expense', '支出'], ['income', '收入'], ['transfer', '转账']].map(([v, l]) => `<button type="button" class="${ui.txnType === v ? 'active' : ''}" data-action="txn-type" data-type="${v}">${l}</button>`).join('')}</div></div>
      <div class="card txn-toolbar">
        <div class="search-box"><svg><use href="#i-search"></use></svg><input id="txnSearch" type="search" placeholder="搜备注、分类或账户…" value="${esc(ui.txnQuery)}" autocomplete="off"></div>
        <select class="select" id="txnFilterAccount" aria-label="按账户筛选"><option value="all">全部账户</option>${X.getState().accounts.map((a) => `<option value="${esc(a.id)}" ${ui.txnAccount === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
        <select class="select" id="txnFilterCategory" aria-label="按分类筛选"><option value="all">全部分类</option><option value="__none__" ${ui.txnCategory === '__none__' ? 'selected' : ''}>转账 / 未分类</option>${catOptions.map((c) => `<option value="${esc(c.id)}" ${ui.txnCategory === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}</select>
      </div>
      <div class="quick-tip" aria-hidden="true"><svg><use href="#i-edit"></use></svg><span>小技巧：点流水金额可以直接改数，还能算加减、改日期，不用打开整笔流水</span></div>
      <div id="txnListWrap">${txnGroupsHTML(list, ui)}</div>`;
  }

  /* ---------- reports ---------- */
  function deltaText(cur, prev, invert = false) {
    if (!prev) return '<span class="muted">— 无上月数据</span>';
    const p = (cur - prev) / prev * 100;
    const good = invert ? p <= 0 : p >= 0;
    return `<span style="color:${good ? 'var(--income)' : 'var(--expense)'}">${p >= 0 ? '↑' : '↓'} ${Math.abs(p).toFixed(1)}%</span> 较上月`;
  }
  function annualChartSVG(year, selMonth) {
    const data = annualSeries(year); const max = Math.max(1, ...data.map((d) => Math.max(d.income, d.expense)));
    const W = 980, H = 250, L = 46, Rr = 16, T = 20, B = 34; const iw = W - L - Rr, ih = H - T - B; const gw = iw / 12;
    let g = '';
    for (let i = 0; i < 4; i++) {
      const y = T + ih * i / 3; const val = max * (3 - i) / 3;
      g += `<line x1="${L}" y1="${y}" x2="${W - Rr}" y2="${y}" stroke="#eee6d8" stroke-width="1" stroke-dasharray="${i === 3 ? '0' : '3 4'}"/><text x="${L - 8}" y="${y + 3}" text-anchor="end" font-size="10" fill="#a59c8b">${i === 3 ? '0' : '¥' + (val >= 10000 ? (val / 10000).toFixed(1) + '万' : nf0.format(val))}</text>`;
    }
    data.forEach((d, i) => {
      const x0 = L + i * gw; const bw = Math.min(20, gw * 0.28); const cx = x0 + gw / 2;
      const hi = ih * d.income / max, he = ih * d.expense / max;
      const sel = d.ym === selMonth;
      if (sel) g += `<rect x="${x0 + 4}" y="${T - 8}" width="${gw - 8}" height="${ih + 12}" rx="10" fill="#f7efdf"/>`;
      g += `<rect x="${cx - bw - 2}" y="${T + ih - hi}" width="${bw}" height="${Math.max(d.income ? 2 : 0, hi)}" rx="${Math.min(4, bw / 2)}" fill="#3d8d69" opacity="${sel ? 1 : 0.72}"><title>${i + 1}月 收入 ${money(d.income)}</title></rect>`;
      g += `<rect x="${cx + 2}" y="${T + ih - he}" width="${bw}" height="${Math.max(d.expense ? 2 : 0, he)}" rx="${Math.min(4, bw / 2)}" fill="#d56848" opacity="${sel ? 1 : 0.72}"><title>${i + 1}月 支出 ${money(d.expense)}</title></rect>`;
      g += `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="10.5" fill="${sel ? '#1e2b26' : '#8f8778'}" font-weight="${sel ? '700' : '400'}">${i + 1}月</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${year} 年每月收支柱状图">${g}</svg>`;
  }
  function renderReports(ui) {
    const ym = ui.month; const year = Number(ym.slice(0, 4)); const prev = addMonths(ym, -1);
    const tt = totalsOfMonth(ym); const pt = totalsOfMonth(prev);
    const rate = tt.income > 0 ? tt.balance / tt.income * 100 : 0;
    const breakdown = categoryBreakdown(ym, 'expense'); const maxCat = breakdown[0]?.amount || 0;
    const maxCompare = Math.max(1, tt.income, tt.expense, pt.income, pt.expense);
    const ds = dailySeries(ym, 'expense'); const maxDay = Math.max(...ds, 0);
    const dayCount = ym === currentMonth() ? todayDate().getDate() : daysInMonth(ym);
    const zeroDays = ds.slice(0, dayCount).filter((v) => v === 0).length;
    return `
      <div class="stat-grid">
        <div class="card stat-card"><div class="lab"><i style="background:var(--income)"></i>本月收入</div><div class="num">${money(tt.income)}</div><div class="sub">${deltaText(tt.income, pt.income)}</div></div>
        <div class="card stat-card"><div class="lab"><i style="background:var(--expense)"></i>本月支出</div><div class="num">${money(tt.expense)}</div><div class="sub">${deltaText(tt.expense, pt.expense, true)}</div></div>
        <div class="card stat-card"><div class="lab"><i style="background:#dca64e"></i>本月结余</div><div class="num">${money(tt.balance)}</div><div class="sub">${deltaText(tt.balance, pt.balance)}</div></div>
        <div class="card stat-card"><div class="lab"><i style="background:#7c9c91"></i>储蓄率</div><div class="num">${tt.income ? Math.max(0, Math.min(999, rate)).toFixed(0) + '%' : '—'}</div><div class="sub">${tt.income ? `每赚 ¥100 存下 ¥${Math.max(0, rate).toFixed(0)}` : '本月还没有收入'}</div></div>
      </div>
      <div class="report-grid">
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">收支对比 <small>${monthShort(ym)} vs ${monthShort(prev)}</small></h2></div>
          <div class="compare-box">
            <div class="compare-col"><div class="cl"><span>本月</span><b>${money(tt.income)} 收 · ${money(tt.expense)} 支</b></div><div class="pbar" style="margin-bottom:8px"><i class="inc" style="width:${tt.income / maxCompare * 100}%"></i></div><div class="pbar"><i class="exp" style="width:${tt.expense / maxCompare * 100}%"></i></div></div>
            <div class="compare-col"><div class="cl"><span>上月</span><b>${money(pt.income)} 收 · ${money(pt.expense)} 支</b></div><div class="pbar" style="margin-bottom:8px"><i class="inc" style="width:${pt.income / maxCompare * 100}%"></i></div><div class="pbar"><i class="exp" style="width:${pt.expense / maxCompare * 100}%"></i></div></div>
          </div>
          <div class="saving-rate"><b>${tt.income ? rate.toFixed(0) + '%' : '—'}</b><span>本月储蓄率 · ${tt.income ? (rate >= 30 ? '存下的钱很扎实，继续保持。' : '慢慢来，先给自己定一个小目标。') : '记下收入后就能看到储蓄率。'}</span></div>
          <div class="saving-rate" style="margin-top:9px"><b>${money(maxDay)}</b><span>本月最大单笔支出 · 共有 ${zeroDays} 天没有花钱</span></div>
        </section>
        <section class="card card-pad">
          <div class="card-head"><h2 class="card-title">支出分类排行</h2><span class="muted small">共 ${breakdown.length} 类</span></div>
          ${breakdown.length ? `<div class="rank-list">${breakdown.slice(0, 7).map((it, i) => `<div class="rank-row"><span class="rank-no">${String(i + 1).padStart(2, '0')}</span><div class="rank-main"><div class="rank-top"><span class="nm"><span>${esc(it.cat.icon)}</span>${esc(it.cat.name)}</span><span class="val">${money(it.amount)}<small>${((it.amount / Math.max(1, tt.expense)) * 100).toFixed(1)}%</small></span></div><div class="rank-bar"><i style="width:${Math.max(2, it.amount / maxCat * 100)}%;background:${it.cat.color}"></i></div></div></div>`).join('')}</div>` : '<div class="empty-state" style="padding:34px 10px"><div class="empty-ic"><svg><use href="#i-chart"></use></svg></div><h3>没有可统计的支出</h3><p>记一笔支出后再来看看。</p></div>'}
        </section>
      </div>
      <section class="card card-pad">
        <div class="card-head"><h2 class="card-title">${year} 年收支走势</h2><div class="legend-inline"><span><i style="background:#3d8d69"></i>收入</span><span><i style="background:#d56848"></i>支出</span></div></div>
        <div class="annual-wrap">${annualChartSVG(year, ym)}</div>
      </section>`;
  }

  /* ---------- budgets ---------- */
  function ringSVG(pct, color = '#3b7d69') {
    const R = 48, C = 2 * Math.PI * R; const p = clamp(pct, 0, 100);
    return `<svg viewBox="0 0 118 118" aria-hidden="true"><circle cx="59" cy="59" r="${R}" fill="none" stroke="#ece5d8" stroke-width="9"/><circle cx="59" cy="59" r="${R}" fill="none" stroke="${pct > 100 ? '#d56848' : pct >= 80 ? '#d5a24f' : color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(p / 100 * C).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 59 59)"/></svg>`;
  }
  function renderBudgets(ui) {
    const ym = ui.month; const tt = totalsOfMonth(ym); const budget = totalBudget();
    const breakdown = categoryBreakdown(ym, 'expense');
    const spent = tt.expense; const pct = budget ? spent / budget * 100 : 0; const left = round2(budget - spent);
    const remainDays = isCurrentMonth(ym) ? Math.max(1, daysInMonth(ym) - todayDate().getDate() + 1) : 0;
    const rows = expCats().map((c) => ({ cat: c, spent: breakdown.find((b) => b.cat.id === c.id)?.amount || 0, budget: catBudget(c.id) })).filter((r) => r.budget > 0 || r.spent > 0).sort((a, b) => {
      const pa = a.budget ? a.spent / a.budget : (a.spent ? 9 : 0); const pb = b.budget ? b.spent / b.budget : (b.spent ? 9 : 0); return pb - pa;
    });
    return `
      <section class="card budget-hero">
        <div class="budget-hero-left">
          <div class="balance-label">${monthLabel(ym)} · 本月预算</div>
          <div class="big"><small>¥</small>${budget ? nf2.format(Math.max(0, left)).replace('-', '−') : '0.00'}</div>
          <div class="hero-sub" style="color:var(--muted)">${budget ? (left >= 0 ? `还剩 ${money(left)} 可以花` : `已经超支 ${money(-left)}，下个月注意一点`) : '还没有设置预算，先定一个安心的数吧'}</div>
          <div class="track"><i class="${pct > 100 ? 'over' : pct >= 80 ? 'warn' : ''}" style="width:${budget ? clamp(pct, 0, 100) : 0}%"></i></div>
          <div class="budget-hero-meta"><span>已支出 <b>${money(spent)}</b></span><span>预算 <b>${money(budget)}</b></span><span>已用 <b>${budget ? pct.toFixed(0) + '%' : '—'}</b></span>${budget && remainDays ? `<span>日均可用 <b>${money(Math.max(0, left) / remainDays)}</b></span>` : ''}<button class="link-btn" data-action="edit-budgets"><svg><use href="#i-edit"></use></svg>调整预算</button></div>
        </div>
        <div class="budget-ring">${ringSVG(pct)}<div class="ring-center"><b>${budget ? Math.min(999, Math.round(pct)) + '%' : '—'}</b><small>${pct > 100 ? '已超支' : '已使用'}</small></div></div>
      </section>
      ${rows.length ? `<div class="budget-grid">${rows.map((r) => {
        const p = r.budget ? r.spent / r.budget * 100 : 0; const cls = p > 100 ? 'over' : p >= 80 ? 'warn' : ''; const rem = r.budget - r.spent;
        return `<section class="card budget-card"><div class="budget-card-head"><span class="b-ic" style="background:${hexToSoft(r.cat.color)}">${esc(r.cat.icon)}</span><div class="b-nm"><b>${esc(r.cat.name)}</b><small>${r.budget ? `预算 ${money(r.budget)}` : '未设预算'}</small></div></div>${r.budget ? `<div class="budget-card-nums"><span>已用 <b>${money(r.spent)}</b></span><span>${p.toFixed(0)}%</span></div><div class="pbar"><i class="${cls}" style="width:${clamp(p, 0, 100)}%;background-color:${p > 100 ? 'var(--expense)' : p >= 80 ? '#d5a24f' : r.cat.color}"></i></div><div class="budget-card-foot"><span>${rem >= 0 ? '还剩' : '超支'} <b>${money(absNum(rem))}</b></span><span>${rem >= 0 && remainDays ? `日均 ${money(rem / remainDays)}` : ''}</span></div>` : `<div class="unset">已花 ${money(r.spent)} · 还没有给这个分类定上限</div>`}</section>`;
      }).join('')}</div>` : `<div class="card"><div class="empty-state"><div class="empty-ic"><svg><use href="#i-target"></use></svg></div><h3>这个月还没有预算</h3><p>给每一类花销划定边界，花起来会更安心。</p><button class="btn primary sm" data-action="edit-budgets"><svg><use href="#i-plus"></use></svg>设置本月预算</button></div></div>`}`;
  }

  /* ---------- accounts ---------- */
  function renderAccounts(ui) {
    const ym = ui.month; const total = totalAssets();
    const assets = X.getState().accounts.reduce((s, a) => s + (accountBalance(a.id) > 0 ? accountBalance(a.id) : 0), 0);
    const debts = X.getState().accounts.reduce((s, a) => s + (accountBalance(a.id) < 0 ? -accountBalance(a.id) : 0), 0);
    return `
      <div class="accounts-top">
        <div><div class="balance-label">全部账户余额</div><div class="accounts-total"><small>¥</small>${nf2.format(total).replace('-', '−')}</div><div class="muted small" style="margin-top:3px">${X.getState().accounts.length} 个账户 · 正资产 ${money(assets)}${debts ? ` · 负债 ${money(debts)}` : ''}</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-action="transfer"><svg><use href="#i-arrow"></use></svg>转一笔</button><button class="btn primary" data-action="add-account"><svg><use href="#i-plus"></use></svg>添加账户</button></div>
      </div>
      <div class="account-grid">
        ${X.getState().accounts.map((a) => {
          const bal = accountBalance(a.id); const flow = accountFlowOfMonth(a.id, ym); const txCount = X.getState().transactions.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
          return `<section class="card account-card" style="--acct-soft:${a.soft};--acct:${a.color}">
            <div class="account-top"><span class="account-ic" style="background:${a.soft}">${esc(a.icon)}</span><div class="account-name"><b>${esc(a.name)}</b><small>${esc(ACCOUNT_TYPES[a.type] || '其他')} · 期初 ${money(a.initial)}</small></div><button class="icon-btn" data-action="edit-account" data-id="${esc(a.id)}" title="编辑账户"><svg><use href="#i-edit"></use></svg></button></div>
            <div class="account-balance"><small>¥</small>${nf2.format(bal).replace('-', '−')}</div>
            <div class="account-flow"><span>本月收入 <b>${money(flow.inc)}</b></span><span>本月支出 <b>${money(flow.exp)}</b></span>${flow.trIn ? `<span>转入 <b>${money(flow.trIn)}</b></span>` : ''}${flow.trOut ? `<span>转出 <b>${money(flow.trOut)}</b></span>` : ''}</div>
            <div class="account-foot"><small>${txCount} 笔往来记录</small><div class="actions"><button class="text-btn dark" data-action="transfer" data-id="${esc(a.id)}"><svg><use href="#i-arrow"></use></svg>转账</button><button class="icon-btn" data-action="edit-account" data-id="${esc(a.id)}" title="编辑"><svg><use href="#i-edit"></use></svg></button></div></div>
          </section>`;
        }).join('')}
        <button class="account-add" data-action="add-account"><span class="plus"><svg><use href="#i-plus"></use></svg></span><b style="font-size:13px">添加一个新账户</b><small style="font-size:11.5px">银行卡、钱包、现金都可以</small></button>
      </div>`;
  }

  /* ---------- settings ---------- */
  function renderSettings(ui) {
    const st = X.getState();
    const size = new Blob([JSON.stringify({ state: st })]).size;
    const isHttp = /^https?:$/.test(location.protocol);
    const catHTML = (type, title) => `<div class="cat-section-title"><b>${title} · ${type === 'expense' ? expCats().length : incCats().length} 个</b><button class="link-btn" data-action="add-category" data-type="${type}"><svg><use href="#i-plus"></use></svg>新增分类</button></div><div class="cat-manage-grid">${(type === 'expense' ? expCats() : incCats()).map((c) => `<span class="cat-chip"><span class="ci" style="background:${hexToSoft(c.color)}">${esc(c.icon)}</span>${esc(c.name)}<button class="cx" data-action="delete-category" data-id="${esc(c.id)}" title="删除分类" aria-label="删除分类 ${esc(c.name)}"><svg><use href="#i-close"></use></svg></button></span>`).join('')}</div>`;
    return `
      <div class="settings-grid">
        <div class="settings-col">
          <section class="card card-pad">
            <div class="card-head"><h2 class="card-title">数据管理 <small>只用你的浏览器保存</small></h2></div>
            <div class="settings-row"><div class="info"><b>本地账本</b><small>当前共 ${st.transactions.length} 笔流水、${st.accounts.length} 个账户、${st.categories.length} 个分类 · 约 ${(size / 1024).toFixed(1)} KB</small></div><span class="local-badge" style="color:var(--income)"><span class="dot" style="background:var(--income);box-shadow:none"></span>已自动保存</span></div>
            <div class="data-actions" style="margin-top:13px">
              <button class="data-btn" data-action="export-json"><svg><use href="#i-download"></use></svg><span><b>导出账本备份</b><small>完整 JSON，可随时恢复</small></span></button>
              <button class="data-btn" data-action="import-json"><svg><use href="#i-upload"></use></svg><span><b>导入账本备份</b><small>读取之前导出的 JSON</small></span></button>
              <button class="data-btn" data-action="export-csv"><svg><use href="#i-list"></use></svg><span><b>导出流水 CSV</b><small>可用 Excel 打开</small></span></button>
              <button class="data-btn" data-action="import-csv"><svg><use href="#i-upload"></use></svg><span><b>导入流水 CSV</b><small>按导出格式追加到账本</small></span></button>
            </div>
            <div class="danger-zone">
              <button class="btn-outline-danger" data-action="load-demo"><svg><use href="#i-spark"></use></svg>载入示例数据</button>
              <button class="btn-outline-danger" data-action="clear-all"><svg><use href="#i-trash"></use></svg>清空所有流水</button>
            </div>
            <p class="about-text" style="margin:12px 0 0">小提示：数据保存在这个浏览器里；换电脑或清理浏览器数据前，记得先「导出账本备份」。</p>
          </section>
          <section class="card card-pad" id="wechatImportCard">
            <div class="card-head"><h2 class="card-title">微信支付账单 <small>导入一次，自动记账</small></h2><span class="local-badge" style="color:var(--income)"><span class="dot" style="background:var(--income);box-shadow:none"></span>本地解析</span></div>
            <p class="about-text">把微信支付导出的个人对账账单导入：自动识别每一笔支出/收入、自动分类、自动匹配支付方式账户，并按交易单号去重——重复导入同一份账单不会多记。</p>
            <div class="settings-row"><div class="info"><b>微信里怎么导出账单</b><small>我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单 → 用于个人对账 → 选时间范围 → 发到邮箱；把邮件里的 ZIP 解压，拿到 .csv 文件。</small></div></div>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px">
              <button class="btn primary" data-action="import-wechat"><svg><use href="#i-upload"></use></svg>选择微信账单 CSV</button>
              <button class="link-btn" data-action="wechat-help">看导入说明与分类规则 <svg><use href="#i-arrow"></use></svg></button>
            </div>
            <p class="about-text" style="margin:10px 0 0">「中性交易」（零钱通转入/转出、信用卡还款、理财等）不计入收支，会自动跳过；重复的交易单号也会跳过。CSV 只在本机解析，不上传任何服务器。</p>
          </section>
          <section class="card card-pad">
            <div class="card-head"><h2 class="card-title">装到手机上 <small>PWA · 像 App 一样使用</small></h2><span class="local-badge" style="color:${isHttp ? 'var(--income)' : 'var(--muted)'}"><span class="dot" style="background:${isHttp ? 'var(--income)' : '#b7ad9c'};box-shadow:none"></span>${isHttp ? '可安装 / 可离线' : '需 https 链接'}</span></div>
            <p class="about-text">小满账本支持 PWA：用手机浏览器打开 HTTPS 地址后，可以把它加到主屏幕，拥有独立图标、全屏窗口，首次打开后断网也能记账。</p>
            <div class="settings-row"><div class="info"><b>iPhone / iPad（Safari）</b><small>用 Safari 打开网址 → 点底部「分享」→「添加到主屏幕」→ 点右上角「添加」。</small></div></div>
            <div class="settings-row"><div class="info"><b>Android（Chrome / Edge）</b><small>打开网址 → 右上角菜单 →「安装应用」或「添加到主屏幕」。</small></div></div>
            <div class="settings-row"><div class="info"><b>手机与电脑的数据</b><small>两端各自保存在本机，不会自动同步；换设备时用上面的「导出 JSON 备份 / 导入账本备份」迁移。</small></div></div>
            <p class="about-text" style="margin:10px 0 0">${isHttp ? `当前地址：${esc(location.origin)}` : '当前是本地文件（file://）打开；要让手机安装，需要通过 HTTPS 链接访问，或使用本地启动器后部署到静态托管。'}</p>
          </section>
          <section class="card card-pad">
            <div class="card-head"><h2 class="card-title">关于小满账本</h2><span class="muted small">v${X.APP_VERSION}.0</span></div>
            <p class="about-text">一个安静、清楚、不联网的个人记账软件。它不要求你注册账号，不把你的支出上传到任何服务器。所有数据都在你本机的浏览器存储里，也可以导出成文件自己保管。</p>
            <div class="settings-row" style="margin-top:6px"><div class="info"><b>快捷键</b><small>在非输入状态下：<span class="kbd">N</span> 记一笔 · <span class="kbd">Esc</span> 关闭弹窗 · 流水页 <span class="kbd">/</span> 搜索</small></div></div>
            <div class="settings-row"><div class="info"><b>设计</b><small>「小满」——小得盈满，细水长流。</small></div></div>
          </section>
        </div>
        <div class="settings-col">
          <section class="card card-pad">
            <div class="card-head"><h2 class="card-title">分类管理 <small>给每一笔一个归属</small></h2></div>
            ${catHTML('expense', '支出分类')}
            ${catHTML('income', '收入分类')}
            <p class="about-text" style="margin:12px 0 0">正在使用的分类不能删除；如要移除，可以先把相关流水改到其它分类。</p>
          </section>
          <section class="card card-pad">
            <div class="card-head"><h2 class="card-title">账户一览</h2><button class="link-btn" data-view="accounts">管理账户 <svg><use href="#i-arrow"></use></svg></button></div>
            <div class="acct-mini-list">${st.accounts.map((a) => `<div class="acct-mini"><span class="ic" style="background:${a.soft}">${esc(a.icon)}</span><span class="nm">${esc(a.name)} <span class="muted small">· ${esc(ACCOUNT_TYPES[a.type] || '其他')}</span></span><span class="val">${money(accountBalance(a.id))}</span></div>`).join('')}</div>
          </section>
        </div>
      </div>`;
  }

  window.XV = {
    renderDashboard, renderTransactions, renderReports, renderBudgets, renderAccounts, renderSettings,
    filteredTxns, txnGroupsHTML, txnSummaryHTML,
  };
})();
