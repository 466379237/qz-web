import type { DoTConditionOrderStatus, DoTDirection, DoTStatus } from '@/types/doT'

/**
 * 日内做T 常量（方向/状态/条件单文案与颜色的唯一来源）
 * 为什么集中：抽屉、首页卡片、明细弹窗都展示同一套文案，散落硬编码极易出现两方向口径不一致。
 */

export interface DoTDirectionMeta {
  label: string
  shortLabel: string
  tagType: 'warning' | 'success'
  openSideLabel: string
  closeSideLabel: string
  /** 入口默认方向提示 */
  desc: string
}

export const DOT_DIRECTION_META: Record<DoTDirection, DoTDirectionMeta> = {
  SELL_FIRST: {
    label: '反T（先卖后买）',
    shortLabel: '反T',
    tagType: 'warning',
    openSideLabel: '卖出',
    closeSideLabel: '回买',
    desc: '用底仓先卖后买，赚取回落差价；可用数量取决于持仓与冻结。',
  },
  BUY_FIRST: {
    label: '正T（先买后卖）',
    shortLabel: '正T',
    tagType: 'success',
    openSideLabel: '买入',
    closeSideLabel: '回卖',
    desc: '先低吸再回卖，回卖只能用原底仓（T+1），需填写可用资金。',
  },
}

export interface DoTStatusMeta {
  label: string
  tagType: 'warning' | 'success' | 'info' | 'danger' | ''
}

export const DOT_STATUS_META: Record<DoTStatus, DoTStatusMeta> = {
  OPEN: { label: '待回补', tagType: 'warning' },
  PARTIAL: { label: '部分已回', tagType: 'warning' },
  FILLED: { label: '已完成', tagType: 'success' },
  ABANDONED: { label: '已结束', tagType: 'info' },
  EXPIRED: { label: '已过期', tagType: 'info' },
}

/** 状态文案按方向区分（OPEN 对反T 是「待回买」、对正T 是「待回卖」） */
export function dotStatusLabel(status: DoTStatus, direction?: DoTDirection): string {
  if (status === 'OPEN' || status === 'PARTIAL') {
    const verb = direction === 'BUY_FIRST' ? '回卖' : '回买'
    return status === 'OPEN' ? `待${verb}` : `部分已${verb}`
  }
  return DOT_STATUS_META[status]?.label || status
}

export function dotStatusTagType(status: DoTStatus): DoTStatusMeta['tagType'] {
  return DOT_STATUS_META[status]?.tagType ?? ''
}

/** 是否仍可继续登记第二腿（后端仅允许 OPEN/PARTIAL） */
export function isActiveStatus(status: DoTStatus): boolean {
  return status === 'OPEN' || status === 'PARTIAL'
}

export const DOT_CONDITION_META: Record<
  DoTConditionOrderStatus,
  { label: string; tagType: 'info' | 'warning' | 'success' | 'danger' | '' }
> = {
  NONE: { label: '未挂', tagType: 'info' },
  PENDING: { label: '计划挂', tagType: 'warning' },
  PLACED: { label: '已挂', tagType: 'success' },
  CANCELLED: { label: '已撤', tagType: 'danger' },
}

export function dotConditionLabel(status: DoTConditionOrderStatus): string {
  return DOT_CONDITION_META[status]?.label || status
}

export function dotConditionTagType(status: DoTConditionOrderStatus): 'info' | 'warning' | 'success' | 'danger' | '' {
  return DOT_CONDITION_META[status]?.tagType ?? ''
}

/** 目标档位（占首腿成交额的比例） */
export const DOT_TARGET_PRESETS = [
  { label: '保守 0.3%', value: 0.003 },
  { label: '标准 0.5%', value: 0.005 },
  { label: '进取 0.8%', value: 0.008 },
] as const
