import {
  DOT_DIRECTION_META,
  DOT_QUOTE_REASON_SHORT,
  DOT_QUOTE_REASON_TEXT,
  dotConditionLabel,
  dotConditionTagType,
} from '@/constants/doT'
import { DOT_ENTRY_TYPE_META } from '@/constants/doTEntry'
import { monitorDurationLabel, remainingHours } from '@/utils/doTWatchWindow'
import type {
  DoTConditionOrderStatus,
  DoTDetailQuote,
  DoTDirection,
  DoTEntry,
  DoTEntryStatus,
  DoTEntryType,
  DoTQuoteReason,
} from '@/types/doT'

/**
 * 做T 统一列表的纯展示函数
 *
 * 为什么抽出来：父行/子行/监听行三套分支都在这张表里渲染，
 * 放组件内会让 DoTEntryTable 超过 300 行；这里只做「数据 → 文案/样式类」映射。
 */

export function typeMetaOf(type: DoTEntryType): (typeof DOT_ENTRY_TYPE_META)[DoTEntryType] {
  return DOT_ENTRY_TYPE_META[type] ?? DOT_ENTRY_TYPE_META.RECORD
}

/** 类型标签：多笔父行带笔数（做T记录 3 笔），单笔/监听保持原标签 */
export function typeLabelOf(row: DoTEntry): string {
  const label = typeMetaOf(row.entryType).label
  return row.isGroup ? `${label} ${row.childCount ?? 0} 笔` : label
}

export function isPendingStatus(status: DoTEntryStatus): boolean {
  return status === 'PENDING_BUY' || status === 'PENDING_SELL'
}

export function directionShortLabel(direction: DoTDirection | null): string {
  return direction ? DOT_DIRECTION_META[direction].shortLabel : '-'
}

export function closeSideLabel(direction: DoTDirection | null): string {
  return direction ? DOT_DIRECTION_META[direction].closeSideLabel : '登记第二腿'
}

export function durationLabel(duration: DoTEntry['monitorDuration']): string {
  return duration ? monitorDurationLabel(duration) : '-'
}

/** 涨红跌绿（A股惯例）；平盘沿用默认文本色 */
export function priceDirectionClass(direction: DoTEntry['priceDirection']): string {
  if (direction === 'up') return 'dot-entry-quote__dir--rise'
  if (direction === 'down') return 'dot-entry-quote__dir--fall'
  return ''
}

export function formatChangePct(changePct: number | null): string {
  if (changePct == null) return '-'
  return `${changePct > 0 ? '+' : ''}${changePct.toFixed(2)}%`
}

/**
 * 列表行 → 详情弹窗行情快照
 * 父行用聚合 quote（浮盈是子行合计），子行/单笔/监听行用自身字段；
 * 已完成记录 reason=not_applicable，弹窗据此说明为什么没有现价。
 */
export function detailQuoteOf(row: DoTEntry): DoTDetailQuote {
  if (row.isGroup) {
    return {
      currentPrice: row.quote?.currentPrice ?? null,
      changePct: row.quote?.changePct ?? null,
      priceDirection: row.quote?.priceDirection ?? null,
      floatProfit: row.floatProfit,
      reason: row.quote?.reason ?? 'not_applicable',
      quoteTime: row.quote?.quoteTime ?? null,
    }
  }
  return {
    currentPrice: row.currentPrice,
    changePct: row.changePct,
    priceDirection: row.priceDirection,
    floatProfit: row.floatProfit,
    reason: row.quoteReason ?? 'not_applicable',
    quoteTime: row.quoteTime,
  }
}

/** 行级行情状态：父行取聚合快照，子行/监听行取自身字段 */
export function quoteReasonOf(row: DoTEntry): DoTQuoteReason {
  const reason = row.isGroup ? (row.quote?.reason ?? 'not_applicable') : (row.quoteReason ?? 'not_applicable')
  return reason
}

/** 行情缺失时的悬浮说明：明确区分 stale / 非交易时段 / 取数失败 */
export function quoteReasonText(row: DoTEntry): string {
  const reason = quoteReasonOf(row)
  if (reason === 'ok') return ''
  return DOT_QUOTE_REASON_TEXT[reason] || DOT_QUOTE_REASON_TEXT.failed
}

/** 行情缺失时的行内短标签（与 tooltip 同源，保证列表上三种原因可区分） */
export function quoteReasonShort(row: DoTEntry): string {
  const reason = quoteReasonOf(row)
  return reason === 'ok' ? '' : (DOT_QUOTE_REASON_SHORT[reason] || DOT_QUOTE_REASON_SHORT.failed)
}

/** 剩余 ≤24h 标 warning、≤1h 标 danger（过期行由状态 tag 表达，不再单独变色） */
export function remainingClass(row: DoTEntry): string {
  if (row.status === 'EXPIRED' || !row.monitorEndAt) return ''
  const hours = remainingHours(row.monitorEndAt)
  if (hours <= 1) return 'dot-entry__remaining--danger'
  if (hours <= 24) return 'dot-entry__remaining--warning'
  return ''
}

export function conditionLabel(status: DoTConditionOrderStatus): string {
  return dotConditionLabel(status)
}

export function conditionTagType(status: DoTConditionOrderStatus): 'info' | 'warning' | 'success' | 'danger' | '' {
  return dotConditionTagType(status)
}

/** 父行条件单聚合文案的 tag 类型：全部已挂=成功、部分=警告、全部未挂=信息 */
export function conditionSummaryTagType(row: DoTEntry): 'info' | 'warning' | 'success' {
  if (row.conditionOrderSummary === '已挂') return 'success'
  if (row.conditionOrderSummary === '未挂') return 'info'
  return 'warning'
}

/** 父行「代表笔」：后端 selectedChildId 指向的那条子行（找不到时回退父行自身字段） */
export function selectedChildOf(row: DoTEntry): DoTEntry | null {
  if (!row.isGroup || !row.children?.length) return null
  return row.children.find((child) => child.id === row.selectedChildId) ?? null
}

/* ---------- 距最新价的点数差（数值由后端计算，这里只做文案与颜色） ---------- */

export interface DoTDistanceView {
  /** 已带方向词与 % 的完整文案（不会出现「还需再跌 -1.2%」的双重否定） */
  text: string
  /** A 股口径红涨绿跌：现价高于关键价 = rise（红）、低于 = fall（绿）、持平 = neutral */
  tone: 'rise' | 'fall' | 'neutral'
  /** 绝对值 ≤0.3%：贴身，前端加轻量高亮 */
  near: boolean
}

/** 「贴身」阈值（百分点）：距离触发价 ≤0.3% 视为贴身 */
export const DISTANCE_NEAR_PCT = 0.3

function absPct(pct: number): string {
  return Math.abs(pct).toFixed(2)
}

/** 距离颜色只看现价相对关键价的涨跌方向（红涨绿跌），与是否有利于做T 无关 */
function toneOf(pct: number): DoTDistanceView['tone'] {
  if (Math.abs(pct) < 0.005) return 'neutral'
  return pct > 0 ? 'rise' : 'fall'
}

/**
 * 距不亏价：
 *   反T：现价高于不亏价 → 还需再跌 x%；现价已低 → 已低 x%（安全区）
 *   正T：现价低于不亏价 → 还需再涨 x%；现价已高 → 已高 x%
 */
export function breakevenDistanceView(
  pct: number | null,
  direction: DoTDirection | null,
): DoTDistanceView | null {
  if (pct == null || !direction) return null
  const abs = absPct(pct)
  const tone = toneOf(pct)
  if (tone === 'neutral') return { text: '已到不亏价', tone, near: true }
  const near = Math.abs(pct) <= DISTANCE_NEAR_PCT
  if (direction === 'SELL_FIRST') {
    return pct > 0
      ? { text: `还需再跌 ${abs}%`, tone, near }
      : { text: `已低 ${abs}%`, tone, near }
  }
  return pct < 0
    ? { text: `还需再涨 ${abs}%`, tone, near }
    : { text: `已高 ${abs}%`, tone, near }
}

/**
 * 距目标价：
 *   未进入目标区 → 「距目标还需再跌/涨 x%」
 *   已进入目标区 → 「已进入目标区」（正好到达）或「已进入目标区，超出 x%」
 */
export function targetDistanceView(
  pct: number | null,
  direction: DoTDirection | null,
): DoTDistanceView | null {
  if (pct == null || !direction) return null
  const abs = absPct(pct)
  const tone = toneOf(pct)
  const near = Math.abs(pct) <= DISTANCE_NEAR_PCT
  const sellFirst = direction === 'SELL_FIRST'
  const inZone = sellFirst ? pct <= 0 : pct >= 0
  if (!inZone) {
    return { text: `距目标还需再${sellFirst ? '跌' : '涨'} ${abs}%`, tone, near }
  }
  if (tone === 'neutral') return { text: '已进入目标区', tone, near: true }
  return { text: `已进入目标区，超出 ${abs}%`, tone, near }
}

/** 距首腿价：只描述偏离幅度，不带方向判断（用于看「卖飞/接刀」） */
export function openDistanceView(pct: number | null): DoTDistanceView | null {
  if (pct == null) return null
  const sign = pct > 0 ? '+' : pct < 0 ? '-' : ''
  return {
    text: `已偏离首腿 ${sign}${absPct(pct)}%`,
    tone: toneOf(pct),
    near: Math.abs(pct) <= DISTANCE_NEAR_PCT,
  }
}

/** 父行汇总：如「3 笔中 2 笔已进入目标区」（无命中返回空串，不占位） */
export function targetReachedSummary(row: DoTEntry): string {
  const count = row.targetReachedCount ?? 0
  if (!row.isGroup || count <= 0) return ''
  return `${row.childCount ?? 0} 笔中 ${count} 笔已进入目标区`
}
