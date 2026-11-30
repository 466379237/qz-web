import type { ColumnConfig } from '@/components/base'
import type { DoTEntryStatus, DoTEntryType, DoTEntryTypeFilter, DoTRecord, DoTTriggerMode } from '@/types/doT'

/** 条件单模式文案（与股感训练 TRAINING_MODES 一致） */
export const DOT_TRIGGER_MODE_LABEL: Record<DoTTriggerMode, string> = {
  DIP_BUY: '反弹买入',
  PULLBACK_SELL: '回落卖出',
  RISE_SELL: '上涨卖出',
  GRID: '网格',
  TP_SL: '止盈止损',
}

/** 条件单下拉顺序（与股感训练一致：网格/止盈止损/回落卖出/反弹买入/上涨卖出） */
const DOT_TRIGGER_MODE_ORDER: DoTTriggerMode[] = ['GRID', 'TP_SL', 'PULLBACK_SELL', 'DIP_BUY', 'RISE_SELL']

/** 条件单下拉选项（表单与筛选共用） */
export const DOT_TRIGGER_MODE_OPTIONS: Array<{ label: string; value: DoTTriggerMode }> = (
  DOT_TRIGGER_MODE_ORDER
).map((value) => ({ value, label: DOT_TRIGGER_MODE_LABEL[value] }))

/** 价格/幅度转为展示文案：非法或空值返回空串，避免出现 NaN */
function fmt(value: unknown): string {
  const n = Number(value)
  return Number.isFinite(n) && n !== 0 ? String(n) : ''
}

type DoTTriggerPick = Pick<
  DoTRecord,
  'triggerMode' | 'triggerParams' | 'triggerMonitorPrice' | 'triggerPct' | 'triggerTargetPrice'
>

/** 提取条件单详情片段（不含类型前缀）；空数组表示无详情 */
function triggerDetailParts(record: DoTTriggerPick | null | undefined): string[] {
  if (!record?.triggerMode) return []
  const params = record.triggerParams || null
  const parts: string[] = []

  if (params) {
    if (record.triggerMode === 'GRID') {
      const unit = params.stepType === 'price' ? '元' : '%'
      if (fmt(params.basePrice)) parts.push(`基准 ${params.basePrice}`)
      if (fmt(params.riseStepValue)) parts.push(`每涨 ${params.riseStepValue}${unit}卖`)
      if (fmt(params.fallStepValue)) parts.push(`每跌 ${params.fallStepValue}${unit}买`)
      if (fmt(params.lower) && fmt(params.upper)) parts.push(`区间 ${params.lower}–${params.upper}`)
    } else if (record.triggerMode === 'TP_SL') {
      if (fmt(params.basePrice)) parts.push(`基准 ${params.basePrice}`)
      if (params.tpMode === 'price' && fmt(params.tpPrice)) {
        parts.push(`止盈 ${params.tpPrice}`)
      } else if (fmt(params.tpPct)) {
        const trailing = params.tpTrailing && fmt(params.tpTrailingPct)
          ? `（回落 ${params.tpTrailingPct}% 卖出）`
          : ''
        parts.push(`止盈 +${params.tpPct}%${trailing}`)
      }
      if (params.slMode === 'price' && fmt(params.slPrice)) {
        parts.push(`止损 ${params.slPrice}`)
      } else if (fmt(params.slPct)) {
        parts.push(`止损 -${params.slPct}%`)
      }
    } else if (record.triggerMode === 'DIP_BUY') {
      if (fmt(params.monitorPrice)) parts.push(`监控 ${params.monitorPrice}`)
      if (fmt(params.bouncePct)) parts.push(`反弹 ${params.bouncePct}%`)
    } else if (record.triggerMode === 'PULLBACK_SELL') {
      if (fmt(params.monitorPrice)) parts.push(`监控 ${params.monitorPrice}`)
      if (fmt(params.pullbackPct)) parts.push(`回落 ${params.pullbackPct}%`)
    } else if (record.triggerMode === 'RISE_SELL') {
      if (params.riseType === 'gain') {
        if (fmt(params.gainPct)) parts.push(`较成本 +${params.gainPct}%`)
      } else if (fmt(params.targetPrice)) {
        parts.push(`目标 ${params.targetPrice}`)
      }
      if (params.basis === 'close') parts.push('收盘确认')
    }
  }

  // 历史记录没有 triggerParams：回退旧三列
  if (!parts.length) {
    if (record.triggerMonitorPrice) parts.push(`监控价 ${record.triggerMonitorPrice}`)
    if (record.triggerPct) parts.push(`幅度 ${record.triggerPct}%`)
    if (record.triggerTargetPrice) parts.push(`目标价 ${record.triggerTargetPrice}`)
  }

  return parts
}

/**
 * 条件单详情文案（不含「类型」前缀）；无详情返回空串。
 * 供行内「类型 tag + 详情」拆分展示，避免与类型 tag 文案重复。
 */
export function formatDoTTriggerDetail(record: DoTTriggerPick | null | undefined): string {
  return triggerDetailParts(record).join(' / ')
}

/**
 * 格式化为一行条件单文案；未设置返回空串（列表里显示「-」）
 * 优先用 triggerParams（股感训练同名参数），历史记录回退旧三列。
 */
export function formatDoTTrigger(record: DoTTriggerPick | null | undefined): string {
  if (!record?.triggerMode) return ''
  const label = DOT_TRIGGER_MODE_LABEL[record.triggerMode] ?? record.triggerMode
  const parts = triggerDetailParts(record)
  return parts.length ? `${label}（${parts.join(' / ')}）` : label
}

/**
 * 统一列表（做T 记录 + 监听股票）的类型/状态文案与颜色（唯一来源）
 * 为什么集中：类型与状态在表格、筛选、统计、空态文案里都要用，散落硬编码会出现两套口径。
 *
 * 注意：后端也会返回 statusLabel，前端展示统一取这里的 meta（文案与颜色一体），
 * 常量必须与后端 DOT_ENTRY_STATUS_LABEL 保持一致（后端有测试断言，改文案需同步）。
 */

export interface DoTEntryTypeMeta {
  label: string
  tagType: 'primary' | 'info'
}

export const DOT_ENTRY_TYPE_META: Record<DoTEntryType, DoTEntryTypeMeta> = {
  RECORD: { label: '做T记录', tagType: 'primary' },
  WATCH: { label: '监听股票', tagType: 'info' },
}

export interface DoTEntryStatusMeta {
  label: string
  tagType: 'warning' | 'primary' | 'success' | 'info'
}

export const DOT_ENTRY_STATUS_META: Record<DoTEntryStatus, DoTEntryStatusMeta> = {
  PENDING_BUY: { label: '待回买', tagType: 'warning' },
  PENDING_SELL: { label: '待回卖', tagType: 'primary' },
  FILLED: { label: '已完成', tagType: 'success' },
  ABANDONED: { label: '已结束', tagType: 'info' },
  MONITORING: { label: '监控中', tagType: 'primary' },
  EXPIRED: { label: '已过期', tagType: 'info' },
}

/** 所有统一状态（ALL 类型下的筛选选项顺序） */
export const DOT_ENTRY_STATUS_ORDER: DoTEntryStatus[] = [
  'PENDING_BUY',
  'PENDING_SELL',
  'MONITORING',
  'FILLED',
  'ABANDONED',
  'EXPIRED',
]

/** 类型 → 可选状态（切类型时状态选项跟着变） */
const STATUS_BY_TYPE: Record<DoTEntryType, DoTEntryStatus[]> = {
  RECORD: ['PENDING_BUY', 'PENDING_SELL', 'FILLED', 'ABANDONED', 'EXPIRED'],
  WATCH: ['MONITORING', 'EXPIRED'],
}

/** 按类型给出状态下拉选项（ALL 返回全部，顺序与列表一致） */
export function entryStatusOptions(type: DoTEntryTypeFilter): Array<{ label: string; value: DoTEntryStatus }> {
  const list = type === 'ALL' ? DOT_ENTRY_STATUS_ORDER : STATUS_BY_TYPE[type]
  return list.map((value) => ({ value, label: DOT_ENTRY_STATUS_META[value].label }))
}

export function entryTypeLabel(type: DoTEntryType): string {
  return DOT_ENTRY_TYPE_META[type].label
}

export function entryStatusLabel(status: DoTEntryStatus): string {
  return DOT_ENTRY_STATUS_META[status]?.label ?? status
}

export function entryStatusTagType(status: DoTEntryStatus): DoTEntryStatusMeta['tagType'] {
  return DOT_ENTRY_STATUS_META[status]?.tagType ?? 'info'
}

/** 统一列表列配置（不开放列排序，顺序由服务端按 updatedAt 倒序返回；单元格由插槽渲染） */
export const DOT_ENTRY_COLUMNS: ColumnConfig[] = [
  { prop: 'entryType', label: '类型', width: 84, fixed: 'left' },
  { prop: 'stockName', label: '股票', minWidth: 160, fixed: 'left' },
  { prop: 'status', label: '状态', width: 96 },
  { prop: 'price', label: '关键价格', minWidth: 170 },
  { prop: 'realtime', label: '实时行情', minWidth: 170 },
  { prop: 'monitor', label: '监听时段', width: 156 },
  { prop: 'conditionOrder', label: '条件单', width: 84 },
  { prop: 'note', label: '备注', minWidth: 140 },
]
