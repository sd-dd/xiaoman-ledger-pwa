/* ==========================================================================
   小满账本 — 微信支付账单导入（个人对账 CSV）
   - 自动找表头（微信账单开头有多行说明文字）
   - 自动识别收支、金额、支付方式、交易单号
   - 关键词自动分类（餐饮/日用/烟酒/交通/…）
   - 支付方式 → 账户映射（零钱 → 微信零钱；招商银行储蓄卡 → 招商银行）
   - 按交易单号去重（重复导入同一份账单不会重复记账）
   纯本地解析，不上传任何内容。
   ========================================================================== */
(function () {
  'use strict';

  const normHeader = (s) => String(s || '').replace(/^\ufeff/, '').replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')').replace(/／/g, '/');
  const trimVal = (s) => String(s == null ? '' : s).replace(/\ufeff/g, '').trim();
  const moneyNum = (s) => {
    const t = String(s || '').replace(/[¥￥,，\s"']/g, '');
    const n = Number(t);
    return Number.isFinite(n) ? Math.abs(n) : NaN;
  };
  const isoDate = (s) => {
    const m = String(s || '').trim().match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (y < 2000 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const stableHash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };

  /* ---------- 关键词自动分类 ---------- */
  const RULES = [
    { id: 'cat_smoke', re: /烟酒|烟草|香烟|卷烟|电子烟|白酒|啤酒|红酒|洋酒|酒水|酒类|茅台|五粮液|泸州老窖|剑南春|烟酒店/ },
    { id: 'cat_home', re: /房租|租金|物业|水费|电费|燃气|天然气|暖气|供暖|自来水|供电|电网|房贷|住房|水电/ },
    { id: 'cat_phone', re: /话费|流量|宽带|中国移动|中国联通|中国电信|中国广电|手机充值|通信|中国铁塔/ },
    { id: 'cat_health', re: /医院|药店|药房|诊所|体检|挂号|医保|医药|买药|口腔|牙科|眼科|卫生院/ },
    { id: 'cat_edu', re: /书店|图书|买书|学费|课程|培训|网课|教育|文具|考试|报名费|学习/ },
    { id: 'cat_transport', re: /滴滴|打车|出租车|网约车|地铁|公交|铁路|12306|火车|高铁|机票|航空|机场|高德|共享单车|哈啰|青桔|加油|中石化|中石油|停车|ETC|高速|通行费|车票|船票|出行/ },
    { id: 'cat_fun', re: /电影|影院|影城|游戏|腾讯视频|爱奇艺|优酷|哔哩哔哩|bilibili|芒果TV|KTV|K歌|景点|门票|旅游|旅行|酒店|宾馆|民宿|健身|台球|剧本杀|密室|演出|展览/ },
    { id: 'cat_social', re: /红包|礼品|礼物|礼金|份子|贺礼|随礼|捐赠|公益|孝敬/ },
    { id: 'cat_daily', re: /超市|便利店|日用|洗衣|干洗|纸巾|清洁|洗护|理发|美发|美容|快递|菜鸟|丰巢|打印|五金|家居|家纺|垃圾袋|电池|日用品|生活用品/ },
    { id: 'cat_food', re: /餐饮|餐厅|饭店|美食|小吃|快餐|面馆|拉面|牛肉面|米线|粉面|粥|包子|饺子|麻辣烫|冒菜|串串|烤肉|火锅|烧烤|咖啡|奶茶|茶饮|饮料|烘焙|面包|蛋糕|甜品|饿了么|美团外卖|肯德基|麦当劳|星巴克|瑞幸|蜜雪|海底捞|食堂|早餐|午餐|晚餐|夜宵|外卖|水果|生鲜|菜市场|买菜|菜店/ },
    { id: 'cat_shopping', re: /淘宝|天猫|京东|拼多多|唯品会|抖音电商|得物|商城|商场|百货|服饰|衣服|鞋|优衣库|耐克|阿迪|数码|电器|手机|电脑|耳机|化妆品|护肤|珠宝|黄金|箱包/ },
    { id: 'cat_smoke', re: /烟酒|烟草|香烟|白酒|啤酒|红酒|洋酒|酒水|茅台/ },
  ];
  const INCOME_RULES = [
    { id: 'inc_salary', re: /工资|薪资|代发|薪酬|月薪/ },
    { id: 'inc_bonus', re: /奖金|绩效|年终奖|提成/ },
    { id: 'inc_part', re: /兼职|稿费|外快|私活|佣金|副业/ },
    { id: 'inc_invest', re: /理财|收益|利息|基金|分红|股票|债券|余额宝|收益发放/ },
    { id: 'inc_back', re: /报销/ },
  ];

  function categoryFor(state, type, typeRaw, party, goods, note) {
    const cats = state.categories.filter((c) => c.type === type);
    const pick = (id) => cats.find((c) => c.id === id) || null;
    const text = `${typeRaw || ''} ${party || ''} ${goods || ''} ${note || ''}`.toLowerCase();
    if (type === 'income') {
      if (/退款|退货|退回/.test(text)) {
        return pick('inc_other') || cats.find((c) => c.name === '其他') || cats[0] || null;
      }
      for (const r of INCOME_RULES) if (r.re.test(text)) {
        const c = pick(r.id) || cats.find((x) => x.name === (r.id === 'inc_salary' ? '工资' : r.id === 'inc_bonus' ? '奖金' : r.id === 'inc_part' ? '兼职' : r.id === 'inc_invest' ? '理财' : '报销'));
        if (c) return c;
      }
      return pick('inc_other') || cats.find((c) => c.name === '其他') || cats[0] || null;
    }
    if (/红包/.test(typeRaw || '')) {
      return pick('cat_social') || cats.find((c) => c.name === '人情') || pick('cat_other') || cats[0] || null;
    }
    if (/转账/.test(typeRaw || '') && !/商户|消费|扫码/.test(typeRaw || '')) {
      return pick('cat_social') || cats.find((c) => c.name === '人情') || pick('cat_other') || cats[0] || null;
    }
    for (const r of RULES) if (r.re.test(text)) {
      const c = pick(r.id);
      if (c) return c;
    }
    return pick('cat_other') || cats.find((c) => c.name === '其他') || cats[cats.length - 1] || null;
  }

  /* ---------- 支付方式 → 账户 ---------- */
  function accountFor(state, payMethod) {
    const raw = trimVal(payMethod);
    const accounts = state.accounts || [];
    if (!accounts.length) return { id: '', name: '未匹配', matched: false };
    let hit = accounts.find((a) => a.name && raw.includes(a.name));
    if (!hit) {
      const base = raw.replace(/[（(].*?[)）]/g, '').replace(/储蓄卡|信用卡|借记卡|银行卡|零钱通|零钱|钱包|支付/g, '').trim();
      if (base) hit = accounts.find((a) => a.name && (base.includes(a.name) || a.name.includes(base)));
    }
    if (!hit && /零钱|零钱通|微信/.test(raw)) {
      hit = accounts.find((a) => /微信|零钱/.test(a.name)) || accounts.find((a) => a.type === 'ewallet') || null;
      if (hit) return { id: hit.id, name: hit.name, matched: true, pay: raw };
    }
    if (!hit) {
      hit = accounts.find((a) => /微信|零钱/.test(a.name)) || accounts.find((a) => a.type === 'ewallet') || accounts[0];
      return { id: hit.id, name: hit.name, matched: false, pay: raw };
    }
    return { id: hit.id, name: hit.name, matched: true, pay: raw };
  }

  /* ---------- 主解析函数 ---------- */
  function parse(text, state) {
    const clean = String(text || '').replace(/^\ufeff/, '');
    const rows = window.XM.parseCSV(clean.replace(/\r\n/g, '\n').replace(/\r/g, '\n'));
    let hIdx = -1;
    for (let i = 0; i < rows.length; i++) {
      const h = rows[i].map(normHeader);
      if (h.some((x) => x.includes('交易时间')) && h.some((x) => x === '收/支' || x === '收支' || x.includes('收/支'))) { hIdx = i; break; }
    }
    if (hIdx < 0) throw new Error('没有找到微信支付账单表头（需要包含「交易时间」和「收/支」等列）。请确认这是「用于个人对账」导出的 CSV。');
    const H = rows[hIdx].map(normHeader);
    const find = (...keys) => H.findIndex((h) => keys.some((k) => h.includes(k)));
    const col = {
      date: find('交易时间'),
      type: find('交易类型'),
      party: find('交易对方'),
      goods: find('商品'),
      dir: H.findIndex((h) => h === '收/支' || h === '收支' || h.includes('收/支')),
      amount: find('金额'),
      pay: find('支付方式'),
      status: find('当前状态'),
      order: find('交易单号'),
      note: find('备注'),
    };
    if (col.date < 0 || col.amount < 0 || col.dir < 0) throw new Error('微信账单表头缺少必要列（交易时间 / 收/支 / 金额）。');
    const cell = (row, i) => (i >= 0 ? trimVal(row[i]) : '');

    const existingSourceIds = new Set(
      (state.meta && state.meta.demo ? [] : state.transactions || [])
        .filter((t) => t.source === 'wechat' && t.sourceId).map((t) => String(t.sourceId))
    );
    const seenFileIds = new Set();
    const items = [];
    const stat = { total: 0, expense: 0, income: 0, neutral: 0, failed: 0, duplicate: 0, invalid: 0 };
    const accountMap = new Map();
    const categoryMap = new Map();
    let from = '', to = '';

    for (let i = hIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row.some((c) => trimVal(c) !== '')) continue;
      const date = isoDate(cell(row, col.date));
      if (!date) { continue; }
      stat.total += 1;
      const dirRaw = cell(row, col.dir);
      const status = cell(row, col.status);
      const typeRaw = cell(row, col.type);
      const party = cell(row, col.party);
      const goods = cell(row, col.goods);
      const pay = cell(row, col.pay);

      if (stat.total > 0 && (!from || date < from)) from = date;
      if (!to || date > to) to = date;

      let type = null;
      if (/^支出/.test(dirRaw)) type = 'expense';
      else if (/^收入/.test(dirRaw)) type = 'income';
      else { stat.neutral += 1; continue; }

      if (/失败|已关闭|已取消|待支付|支付中|未支付|已撤销|已退回|已过期/.test(status)) { stat.failed += 1; continue; }

      const amount = moneyNum(cell(row, col.amount));
      if (!Number.isFinite(amount) || amount <= 0) { stat.invalid += 1; continue; }

      let order = cell(row, col.order).replace(/^["'\s]+|["'\s]+$/g, '');
      if (!order || order === '/' || order === '-') {
        order = 'auto_' + stableHash(`${date}|${typeRaw}|${party}|${goods}|${amount}|${status}`);
      }
      if (seenFileIds.has(order)) { stat.duplicate += 1; continue; }
      seenFileIds.add(order);
      if (existingSourceIds.has(order)) { stat.duplicate += 1; continue; }

      const cat = categoryFor(state, type, typeRaw, party, goods, '');
      const acc = accountFor(state, pay);
      let noteParts = [party];
      if (goods && goods !== '/' && goods !== party && !/^[\s\-—]+$/.test(goods)) noteParts.push(goods);
      let note = noteParts.filter(Boolean).join(' · ');
      if (!note) note = typeRaw || '微信支付';
      if (/退款|退货/.test(typeRaw) && !/退款|退货/.test(note)) note = `退款 · ${note}`;
      if (/红包/.test(typeRaw) && !note.includes('红包')) note = `微信红包 · ${note}`;
      note = note.slice(0, 60);

      const item = {
        type, amount: Math.round(amount * 100) / 100, date,
        accountId: acc.id, categoryId: cat ? cat.id : null,
        note, source: 'wechat', sourceId: order,
        _catName: cat ? cat.name : '未分类', _catIcon: cat ? cat.icon : '🧾',
        _accName: acc.name, _matched: acc.matched, _pay: pay, _typeRaw: typeRaw,
      };
      items.push(item);
      if (type === 'expense') stat.expense += 1; else stat.income += 1;
      const mk = acc.matched ? acc.name : `${acc.name}（未匹配 ${pay || '—'}）`;
      accountMap.set(mk, (accountMap.get(mk) || 0) + 1);
      const ck = cat ? `${cat.icon} ${cat.name}` : '未分类';
      categoryMap.set(ck, (categoryMap.get(ck) || 0) + 1);
    }

    return {
      ok: true, items, stat, from, to,
      accounts: [...accountMap.entries()].map(([name, count]) => ({ name, count })),
      categories: [...categoryMap.entries()].map(([name, count]) => ({ name, count })),
      unmatched: items.filter((x) => !x._matched).length,
      demo: !!(state.meta && state.meta.demo),
      headerRow: hIdx,
    };
  }

  window.XWechat = { parse, categoryFor, accountFor, _rules: RULES };
})();
