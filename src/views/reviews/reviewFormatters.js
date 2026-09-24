/**
 * 个人复盘页 - 展示层纯函数格式化助手（拆分计划步骤 6）
 * 从 PersonalReview.vue 抽出的无状态格式化/标签映射函数，供页面与各子组件共享。
 * 有状态的计算（trendText/currentVolume 等）保留在使用它们的子组件内。
 */
import { mapToStockAiAssessment } from '@/types/stockAi'
import { getPriceDigits } from '@/utils/format'

/**
 * 构建当前持股的统一 AI 评估结构（与股票测评页一致）
 * 页面（TOC 过滤）与 StockAssessmentCard（渲染）共用，避免逻辑重复。
 * @param {object|null} holding 当前持股
 * @param {object|null} aiReviewResult AI 复盘结果
 * @param {object|null} officialQuote 权威日K行情
 */
export function buildCurrentAiAssessment(holding, aiReviewResult, officialQuote) {
  if (!holding) return null
  const stocks = aiReviewResult?.stocks
  const matched = Array.isArray(stocks)
    ? stocks.find((s) => String(s.code) === String(holding.stockCode))
    : null
  const base = mapToStockAiAssessment(matched, holding)
  if (!base) return null
  // 与「今日涨跌」共用权威日K，覆盖收盘价/涨跌幅/数据日期
  const quote = officialQuote
  if (quote && Number.isFinite(Number(quote.close)) && Number(quote.close) > 0) {
    base.price = Number(quote.close)
    base.changePct = quote.changePct != null && Number.isFinite(Number(quote.changePct))
      ? Number(quote.changePct)
      : null
    base.dataDate = quote.tradeDate || base.dataDate || ''
  }
  return base
}

/** 金额格式化：≥1万显示"xx.xx 万"，否则保留两位小数 */
export function formatMoney(val) {
  const num = Number(val)
  if (isNaN(num)) return '-'
  if (Math.abs(num) >= 10000) return `${(num / 10000).toFixed(2)} 万`
  return num.toFixed(2)
}

/** 盈亏率格式化：带正负号与百分号 */
export function formatPnl(val) {
  const num = Number(val)
  if (isNaN(num)) return '-'
  return `${num >= 0 ? '+' : ''}${num.toFixed(2)}%`
}

/** 盈亏颜色类名：红盈绿亏（A股惯例） */
export function pnlClass(val) {
  const num = Number(val)
  if (isNaN(num)) return ''
  return num >= 0 ? 'ai-pnl-profit' : 'ai-pnl-loss'
}

/** 盈亏值格式化金额（与盈利格式对齐） */
export function formatHighestProfit(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '-'
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)} 元`
}

/** 盈亏颜色 class（红涨绿跌，0 时黑） */
export function formatPnlClass(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return ''
  if (n > 0) return 'profit'
  if (n < 0) return 'loss'
  return ''
}

/** 收盘价格式化：按证券类型取小数位，无值或非正数显示 -（禁止用假数据凑数） */
export function formatClosePrice(val, code) {
  const num = Number(val)
  if (val == null || val === '' || isNaN(num) || num <= 0) return '-'
  return num.toFixed(getPriceDigits(code))
}

/** 价格格式化：按证券类型取小数位（股票 2 / ETF·转债 3），支持负值，空值显示 - */
export function formatPrice(val, code) {
  const num = Number(val)
  if (val == null || val === '' || isNaN(num)) return '-'
  return num.toFixed(getPriceDigits(code))
}

/** 日期归一为 YYYY-MM-DD（关联事件评估/关注时间展示） */
export function formatDateOnly(val) {
  if (!val) return '-'
  return String(val).slice(0, 10)
}

/**
 * 成交量格式化：股 → 万手/手（与后端 applyAuthoritativeQuotesToAiResult 的 formatVolumeText 口径一致）
 * 无有效成交量时返回 '-'（不编造数据）
 */
export function formatVolumeText(volumeShares) {
  if (volumeShares == null || !Number.isFinite(Number(volumeShares)) || Number(volumeShares) <= 0) return '-'
  const v = Number(volumeShares)
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}万手`
  if (v >= 100) return `${(v / 100).toFixed(0)}手`
  return `${v}股`
}

/** 涨跌颜色类：红涨绿跌（A股惯例），横盘灰色 */
export function predictionClass(val) {
  if (val === '上涨') return 'up'
  if (val === '下跌') return 'down'
  return 'flat'
}

/** 关联事件影响方向颜色：利好红 / 利空绿 / 中性灰（A股惯例） */
export function evtImpactClass(impact) {
  if (impact === '利好') return 'impact-up'
  if (impact === '利空') return 'impact-down'
  return 'impact-flat'
}

/** 近3天公告/资讯类型中文标签 */
export function newsTypeLabel(type) {
  switch (type) {
    case 'NOTICE': return '公告'
    case 'RESEARCH': return '研报'
    case 'INV_NEWS': return '财经资讯'
    case 'NEWS': return '新闻'
    case 'OTHER': return '其他'
    default: return String(type || '资讯')
  }
}

/** 近3天公告/资讯类型 el-tag 颜色映射 */
export function newsTypeTagType(type) {
  switch (type) {
    case 'NOTICE': return 'danger'   // 公告：红色（重要、权威、必看）
    case 'RESEARCH': return 'success' // 研报：绿色
    case 'INV_NEWS': return 'primary' // 财经资讯：蓝色
    case 'NEWS': return 'info'        // 一般新闻：灰色
    default: return 'info'
  }
}

/** 操作方向标签映射（红涨绿跌，A股惯例） */
const actionLabelMap = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
export const actionLabel = (action) => actionLabelMap[action] || action
const actionTagTypeMap = { BUY: 'danger', SELL: 'success', WATCH: 'info' }
export const actionTagType = (action) => actionTagTypeMap[action] || 'info'

/** 计划状态标签映射 */
const planStatusLabelMap = {
  PENDING: '待执行', EXECUTED: '已执行', REVIEWED: '已复盘', CANCELLED: '已取消', SKIPPED: '已跳过',
}
export const planStatusLabel = (status) => planStatusLabelMap[status] || status
const planStatusTagTypeMap = {
  PENDING: '', EXECUTED: 'warning', REVIEWED: 'success', CANCELLED: 'info', SKIPPED: 'info',
}
export const planStatusTagType = (status) => planStatusTagTypeMap[status] || 'info'

/** 价格变化 class（涨红色、跌绿色） */
export function priceChangeClass(newVal, oldVal) {
  const n = Number(newVal); const o = Number(oldVal)
  if (!Number.isFinite(n) || !Number.isFinite(o)) return ''
  if (Math.abs(n - o) < 0.0001) return ''
  return n > o ? 'profit' : 'loss'
}

/** 格式化变化幅度百分比，或百分比值的增量（isPctVal=true 时） */
export function formatDeltaPercent(newVal, oldVal, isPctVal = false) {
  const n = Number(newVal); const o = Number(oldVal)
  if (!Number.isFinite(n) || !Number.isFinite(o)) return '-'
  const diff = isPctVal ? (n - o) : (o === 0 ? 0 : ((n - o) / o) * 100)
  if (Math.abs(diff) < 0.01) return '持平'
  const sign = diff > 0 ? '+' : ''
  return `${sign}${diff.toFixed(2)}${isPctVal ? 'pct' : '%'}`
}
