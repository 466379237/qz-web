import type {
  DoTAlertCondition,
  DoTAlertLevel,
  DoTConditionOrderStatus,
  DoTDirection,
  DoTQuoteReason,
  DoTStatus,
} from '@/types/doT'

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

/* ==================== P1 盘中提醒 ==================== */

/** 提醒条件文案（通知标题/铃铛 tooltip 的唯一来源） */
export const DOT_ALERT_CONDITION_META: Record<DoTAlertCondition, { label: string }> = {
  ENTER_ZONE: { label: '进入建议区' },
  BELOW_SUGGEST: { label: '跌破建议区' },
  ABOVE_SUGGEST: { label: '涨破建议区' },
  LATE_DECISION: { label: '尾盘临近未决策' },
  SUITABILITY_FLIP: { label: '适配性反转' },
  KEY_PRICE_BREAK: { label: '到价提醒' },
  DIVERGENCE_TOP: { label: '顶背离提醒' },
  DIVERGENCE_BOTTOM: { label: '底背离提醒' },
}

export function dotAlertConditionLabel(condition: DoTAlertCondition): string {
  return DOT_ALERT_CONDITION_META[condition]?.label || condition
}

/**
 * 级别 → Element Plus 通知类型（danger 在 ElNotification 中对应 error）
 */
export const DOT_ALERT_LEVEL_META: Record<
  DoTAlertLevel,
  { label: string; notifyType: 'error' | 'warning' | 'info' }
> = {
  danger: { label: '紧急', notifyType: 'error' },
  warning: { label: '提醒', notifyType: 'warning' },
  info: { label: '提示', notifyType: 'info' },
}

/** 默认静音时长（分钟），与后端 do_t_alert_mute_min 默认值一致 */
export const DOT_ALERT_DEFAULT_MUTE_MIN = 30

/** 前端未读提醒轮询间隔（ms）：后端 tick 15s，前端 30s 足够，兼顾时效与请求量 */
export const DOT_ALERT_POLL_INTERVAL_MS = 30_000

/** 单轮拉取上限（只看未读，正常一个交易日远小于该值） */
export const DOT_ALERT_FETCH_LIMIT = 100

/** sessionStorage 键：当天已弹过通知的提醒 uuid（刷新不重弹，跨天自动失效） */
export const DOT_ALERT_NOTIFIED_KEY = 'do_t_alert_notified'

/**
 * 列表行情缺失原因 → 悬浮提示文案
 * 为什么要有：显示「-」时必须让用户知道是「没到交易时段」还是「取数失败」，
 * 否则无法判断要不要刷新或稍后再看。
 */
export const DOT_QUOTE_REASON_TEXT: Record<DoTQuoteReason, string> = {
  ok: '',
  stale: '行情超过 90 秒未更新，暂不参与判定',
  non_session: '非交易时段（09:30-11:30 / 13:00-15:00）',
  failed: '取数失败，请稍后刷新',
  not_applicable: '已完成/已结束，不再取实时价',
}

/**
 * 行情缺失原因的**短标签**（列表/详情直接显示在「-」旁边）
 * 为什么另起一份：tooltip 是完整解释，行内空间只够 4~6 个字，
 * 但三种原因必须能一眼区分，不能都只显示「-」。
 */
export const DOT_QUOTE_REASON_SHORT: Record<DoTQuoteReason, string> = {
  ok: '',
  stale: '行情已过期',
  non_session: '非交易时段',
  failed: '取数失败',
  not_applicable: '已完成/已结束',
}

