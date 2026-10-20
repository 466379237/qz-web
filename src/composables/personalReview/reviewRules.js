/**
 * 个人复盘 - 提交门禁规则表
 *
 * 背景：原先「下一只 / 完成个人复盘」把 10 余条业务规则写成串行 if，
 * 一轮只报一条（用户要反复点击 10 次才能提交），且同一规则在两个函数里各写一遍、
 * 口径已经开始漂移（止损是否已配置：一处看表单、一处看库）。
 *
 * 本模块把每条规则收敛为「输入 context → 输出 issue 列表」的纯函数：
 * - 规则集中在一个数组里，加规则 = 加一项；
 * - 一次跑完所有规则，前端一次弹窗列全（ReviewIssueDialog）；
 * - 不依赖 Vue / Element Plus，可直接单测。
 */

/** 规则命中后的定位锚点（对应环节2 卡片的 data-toc-key） */
export const ISSUE_ANCHOR = {
  stopLoss: 'conditionTrading',
  gridBase: 'conditionTrading',
  stopLossBelowCost: 'conditionTrading',
  gridLowerLimit: 'conditionTrading',
  gridNextBuyGap: 'conditionTrading',
  gridFrozenQty: 'conditionTrading',
  stockSource: 'strategyConfig',
  dkStatus: 'indicator',
  note: 'reviewNotes',
}

/** 规则表（顺序即弹窗内的展示顺序：先资金安全，再表单必填） */
export const REVIEW_RULES = [
  {
    key: 'stopLoss',
    label: '止损价',
    /** stock=逐只校验；currentOnly=只校验当前股 */
    scope: 'stock',
    check(h, ctx) {
      const stop = Number(ctx.valueOf(h.stockCode, 'stopLossPrice'))
      if (stop > 0) return null
      return { reason: '未填写止损价（撤离条件）' }
    },
  },
  {
    key: 'stopLossBelowCost',
    label: '盈利止损价低于成本',
    scope: 'stock',
    check(h, ctx) {
      if (!ctx.isProfit(h.stockCode)) return null
      const stop = Number(ctx.valueOf(h.stockCode, 'stopLossPrice'))
      const cost = Number(ctx.costOf(h))
      // 缺止损价由 stopLoss 规则报，这里只管「填了但填低了」
      if (!(stop > 0) || !(cost > 0)) return null
      if (stop >= cost) return null
      return { reason: `止损价 ${ctx.fmtPrice(stop, h.stockCode)} 低于成本价 ${ctx.fmtPrice(cost, h.stockCode)}（盈利股止损应随盈利上移）` }
    },
  },
  {
    key: 'gridBase',
    label: '网格基准价',
    scope: 'stock',
    check(h, ctx) {
      if (!ctx.isGridActive(h.stockCode)) return null
      if (Number(ctx.valueOf(h.stockCode, 'gridBasePrice')) > 0) return null
      return { reason: '已启动网格交易但未填写基准价（网格买卖价的计算锚点）' }
    },
  },
  {
    key: 'gridLowerLimit',
    label: '网格价格下限',
    scope: 'stock',
    check(h, ctx) {
      const limit = Number(ctx.valueOf(h.stockCode, 'gridPriceLowerLimit'))
      const stop = Number(ctx.valueOf(h.stockCode, 'stopLossPrice'))
      // 缺任一项不拦截：止损缺失由 stopLoss 规则报，基准价缺失由 gridBase 报
      if (!(limit > 0) || !(stop > 0) || limit >= stop) return null
      return { reason: `价格下限 ${ctx.fmtPrice(limit, h.stockCode)} 低于止损价 ${ctx.fmtPrice(stop, h.stockCode)}（下边界价不得低于止损价）` }
    },
  },
  {
    key: 'gridNextBuyGap',
    label: '买入价与止损价间距',
    scope: 'stock',
    check(h, ctx) {
      if (!ctx.isGridActive(h.stockCode)) return null
      const gap = ctx.calcGridGap({
        base: ctx.valueOf(h.stockCode, 'gridBasePrice'),
        down: ctx.valueOf(h.stockCode, 'gridTradingDown'),
        stop: ctx.valueOf(h.stockCode, 'stopLossPrice'),
        minGapPct: ctx.minGapPct,
      })
      if (!gap?.tooClose) return null
      return {
        reason: `下次买入价与止损价仅相差 ${Number(gap.gapPct ?? 0).toFixed(1)}%，不足止损价的 ${ctx.minGapPct}%（买入后极易立刻触发止损）`,
      }
    },
  },
  {
    key: 'gridFrozenQty',
    label: '网格冻结数量',
    scope: 'stock',
    check(h, ctx) {
      // 仅「盈利模式 + 已启动网格交易」要求冻结底仓，保证网格继续做 T
      if (!ctx.isProfit(h.stockCode) || !ctx.isGridActive(h.stockCode)) return null
      if (Number(ctx.valueOf(h.stockCode, 'gridFrozenQty')) > 0) return null
      return { reason: '盈利且已启动网格交易，未填写冻结数量（需冻结底仓继续做 T）' }
    },
  },
  {
    key: 'stockSource',
    label: '股票来源',
    scope: 'currentOnly',
    check(h, ctx) {
      const v = String(ctx.valueOf(h.stockCode, 'stockSource') ?? '').trim()
      if (v) return null
      return { reason: '未选择股票来源' }
    },
  },
  {
    key: 'dkStatus',
    label: '股票指标',
    scope: 'currentOnly',
    check(h, ctx) {
      const missing = []
      if (!String(ctx.valueOf(h.stockCode, 'dkStatus') ?? '').trim()) missing.push('DK状态')
      if (!String(ctx.valueOf(h.stockCode, 'bollStatus') ?? '').trim()) missing.push('BOLL状态')
      if (!missing.length) return null
      return { reason: `未选择${missing.join(' / ')}` }
    },
  },
  {
    key: 'note',
    label: '复盘笔记',
    scope: 'currentOnly',
    check(h, ctx) {
      const note = String(ctx.noteOf(h) ?? '').trim()
      if (!note) return { reason: '复盘笔记为空' }
      if (ctx.isTemplateOnlyNote(note)) return { reason: '复盘笔记仍是模板原文，未补充任何内容' }
      return null
    },
  },
]

/**
 * 跑一遍规则表，返回全部问题（按规则顺序、再按持股顺序）
 * @param {object} ctx 规则上下文，见 buildRuleContext（usePersonalReview.js）
 * @param {'current'|'all'} ctx.scope current=只校验当前股；all=校验全部持股
 * @returns {Array<{key,label,anchor,stockCode,stockName,reason}>}
 */
export function runReviewRules(ctx) {
  const holdings = Array.isArray(ctx.holdings) ? ctx.holdings : []
  const targets = ctx.scope === 'all'
    ? holdings
    : holdings.filter(h => h?.stockCode === ctx.currentCode)

  const issues = []
  for (const rule of REVIEW_RULES) {
    const list = rule.scope === 'currentOnly'
      ? targets.filter(h => h?.stockCode === ctx.currentCode)
      : targets
    for (const h of list) {
      if (!h?.stockCode) continue
      const hit = rule.check(h, ctx)
      if (!hit) continue
      issues.push({
        key: rule.key,
        label: rule.label,
        anchor: ISSUE_ANCHOR[rule.key],
        stockCode: h.stockCode,
        stockName: h.stockName,
        reason: hit.reason,
      })
    }
  }
  return issues
}

/**
 * 把问题列表按股票分组，供弹窗渲染（同一只股票的多条问题聚在一起）
 * @param {Array} issues runReviewRules 返回值
 * @returns {Array<{stockCode,stockName,items:Array}>}
 */
export function groupIssuesByStock(issues = []) {
  const map = new Map()
  for (const issue of issues) {
    if (!map.has(issue.stockCode)) {
      map.set(issue.stockCode, { stockCode: issue.stockCode, stockName: issue.stockName, items: [] })
    }
    map.get(issue.stockCode).items.push(issue)
  }
  return [...map.values()]
}
