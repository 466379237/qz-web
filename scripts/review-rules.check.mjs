/**
 * 复盘门禁规则表 - 轻量回归检查（无需测试框架）
 *
 * 运行：npm run test:rules
 *
 * 为什么要有它：提交门禁直接决定「这只股票能不能存」，改错一条规则
 * 要么放行脏数据、要么把用户卡死。规则表是纯函数，最适合用最便宜的方式锁住行为。
 */
import { runReviewRules, groupIssuesByStock } from '../src/composables/personalReview/reviewRules.js'

let failed = 0
function assert(cond, message) {
  if (cond) return
  failed += 1
  console.error(`  ✗ ${message}`)
}
function ok(message) {
  console.log(`  ✓ ${message}`)
}

/** 构造一份「问题很多」的上下文：当前股几乎全缺，另一只股票完全合规 */
function buildContext() {
  const holdings = [
    { stockCode: '000063', stockName: '中兴通讯', id: 1, costPrice: 30 },
    { stockCode: '601899', stockName: '紫金矿业', id: 2, costPrice: 10 },
  ]
  const pool = {
    '000063': { isProfit: true, stockSource: '' },
    '601899': { isProfit: true, stopLossPrice: 11, gridBasePrice: 20, gridPriceLowerLimit: 21, stockSource: '自选', dkStatus: 'D', bollStatus: '中间' },
  }
  const form = {
    stockSource: '', dkStatus: '', bollStatus: '',
    stopLossPrice: 12, gridBasePrice: 13, gridTradingDown: 5,
    gridPriceLowerLimit: 12.8, gridFrozenQty: 0,
  }
  return {
    scope: 'all',
    holdings,
    currentCode: '000063',
    minGapPct: 1,
    valueOf: (code, field) => (code === '000063' ? (field in form ? form[field] : undefined) : pool[code]?.[field]),
    isGridActive: (code) => code === '000063',
    isProfit: (code) => pool[code]?.isProfit === true,
    costOf: (h) => h.costPrice,
    calcGridGap: ({ base, down, stop }) => {
      const nextBuyRaw = Number(base) * (1 - Number(down) / 100)
      const gapPct = Number(stop) > 0 ? ((nextBuyRaw - Number(stop)) / Number(stop)) * 100 : 999
      return { tooClose: gapPct < 1, gapPct, nextBuyRaw }
    },
    fmtPrice: (v) => String(v),
    noteOf: () => '【今天复盘】',
    isTemplateOnlyNote: (note) => note.trim() === '【今天复盘】',
  }
}

console.log('reviewRules 回归检查')

/* 1. 一次跑完：5 类问题应全部命中，而不是只报第一条 */
const ctx = buildContext()
const issues = runReviewRules(ctx)
const currentKeys = issues.filter(i => i.stockCode === '000063').map(i => i.key)
assert(currentKeys.includes('stopLossBelowCost'), '盈利股止损价低于成本价应命中')
assert(currentKeys.includes('gridFrozenQty'), '盈利+网格未填冻结数量应命中')
assert(currentKeys.includes('stockSource'), '股票来源为空应命中')
assert(currentKeys.includes('dkStatus'), '未选 DK/BOLL 应命中')
assert(currentKeys.includes('note'), '笔记仍是模板原文应命中')
ok(`一次跑完返回 ${issues.length} 条问题（当前股 ${currentKeys.length} 条）`)

/* 2. 合规股票不应被误伤 */
const other = issues.filter(i => i.stockCode === '601899')
assert(other.length === 0, `合规股票不应产生问题，实际 ${other.map(i => i.key).join(',')}`)
ok('合规股票零误报')

/* 3. scope=current 不返回其他股票 */
const currentOnly = runReviewRules({ ...ctx, scope: 'current' })
assert(!currentOnly.some(i => i.stockCode === '601899'), 'scope=current 不应包含其他股票')
ok('scope 隔离正确')

/* 4. 已填好的当前股应零问题（门禁不该卡住正常提交） */
const goodCtx = {
  ...buildContext(),
  valueOf: (code, field) => {
    if (code !== '000063') return undefined
    const goodForm = {
      stockSource: '自选', dkStatus: 'D', bollStatus: '中间',
      stopLossPrice: 32, gridBasePrice: 35, gridTradingDown: 5,
      gridPriceLowerLimit: 33, gridFrozenQty: 100,
    }
    return goodForm[field]
  },
  noteOf: () => '【今天复盘】今天放量突破，明天看能否站稳。',
  isTemplateOnlyNote: (note) => note.trim() === '【今天复盘】',
}
const goodIssues = runReviewRules({ ...goodCtx, scope: 'current' })
assert(goodIssues.length === 0, `填好后不应有问题，实际：${goodIssues.map(i => i.key + ':' + i.reason).join(' | ')}`)
ok('填写完整时可正常通过门禁')

/* 5. 分组展示：问题按股票聚合，弹窗可分组渲染 */
const groups = groupIssuesByStock(issues)
assert(groups.length === 1 && groups[0].stockCode === '000063', '应按股票分组')
assert(groups[0].items.length === currentKeys.length, '分组后条数应与原始问题数一致')
ok(`分组结果：${groups.map(g => `${g.stockName}(${g.items.length} 条)`).join('、')}`)

if (failed) {
  console.error(`\n失败 ${failed} 项`)
  process.exit(1)
}
console.log('\n全部通过 ✓')
