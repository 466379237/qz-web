import type { ColumnConfig } from '@/components/base'
import type { DoTEntryStatus, DoTEntryType, DoTEntryTypeFilter } from '@/types/doT'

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
  /** 空态文案（按当前筛选说明「没有做T记录」还是「没有监听股票」） */
  emptyText: string
}

export const DOT_ENTRY_TYPE_META: Record<DoTEntryType, DoTEntryTypeMeta> = {
  RECORD: { label: '做T记录', tagType: 'primary', emptyText: '没有做T记录' },
  WATCH: { label: '监听股票', tagType: 'info', emptyText: '没有监听股票' },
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

/** 统一列表列配置（排序仅开放「最近活动」；其余列由单元格插槽渲染） */
export const DOT_ENTRY_COLUMNS: ColumnConfig[] = [
  { prop: 'entryType', label: '类型', width: 96 },
  { prop: 'stockName', label: '股票', minWidth: 150 },
  { prop: 'status', label: '状态', width: 100 },
  { prop: 'direction', label: '方向/时长', width: 100 },
  { prop: 'price', label: '关键价格', minWidth: 150 },
  { prop: 'realtime', label: '实时行情', minWidth: 160 },
  { prop: 'monitor', label: '监听时段', width: 170 },
  { prop: 'conditionOrder', label: '条件单', width: 90 },
  { prop: 'note', label: '备注', minWidth: 120 },
  { prop: 'updatedAt', label: '最近活动', width: 150, sortable: 'custom' },
]
