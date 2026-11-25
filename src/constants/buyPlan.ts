/**
 * 买入计划 / 基数 / 违纪 展示文案（前端唯一口径）
 *
 * 后端只返回英文枚举；「正T/倒T」方向文案统一复用 constants/doT.ts 的 DOT_DIRECTION_META，
 * 本文件不再重复定义方向文案。
 */
import type {
  BuyPlanConditionStatus,
  BuyPlanExecutionStatus,
  BuyPlanTriggerType,
  DisciplineSeverity,
  DisciplineStatus,
  DisciplineViolationType,
  StockBaselineSource,
} from '@/types'

/** 计划状态文案与标签色 */
export const BUY_PLAN_STATUS_META: Record<BuyPlanConditionStatus, { label: string; type: string }> = {
  PENDING: { label: '待成交', type: 'warning' },
  PARTIAL_FILLED: { label: '部分成交', type: 'primary' },
  FILLED: { label: '已成交', type: 'success' },
  CANCELLED: { label: '已撤销', type: 'info' },
}

/** 执行状态文案 */
export const BUY_PLAN_EXECUTION_LABEL: Record<BuyPlanExecutionStatus, string> = {
  NO_FILL: '未成交',
  PARTIAL: '部分成交',
  FULL: '全部成交',
  EXCEEDED: '超出计划',
  UNMATCHED: '数量不匹配',
}

/** 触发类型文案 */
export const BUY_PLAN_TRIGGER_LABEL: Record<BuyPlanTriggerType, string> = {
  PRICE_BELOW: '低于触发价买入',
  PRICE_ABOVE: '高于触发价买入',
}

/** 基数来源文案 */
export const BASELINE_SOURCE_LABEL: Record<StockBaselineSource, string> = {
  FIRST_TRADE: '首次成交',
  CARRY: '上一复盘结转',
  PLAN_FILL: '计划成交',
  MANUAL: '手动设定',
  T_RECORD: '做T记录',
}

/** 持股数量三类口径与转换入口文案（做T方向文案复用 constants/doT.ts） */
export const SHARE_QUANTITY_LABEL = {
  baseline: '基数',
  dotQty: '做T数',
  holdingQty: '实际持仓',
  convert: '转为基数',
  convertBatch: '批量转为基数',
  dotSectionTitle: '做T持股',
} as const

/** 违纪类型文案 */
export const DISCIPLINE_TYPE_LABEL: Record<DisciplineViolationType, string> = {
  UNRECORDED_BUY: '新增股票未登记计划',
  UNRECORDED_T: '增量买入未登记做T',
}

/** 严重级别文案：INFO 只是提示，不算违纪次数 */
export const DISCIPLINE_SEVERITY_META: Record<DisciplineSeverity, { label: string; type: string }> = {
  INFO: { label: '提示', type: 'info' },
  WARN: { label: '违纪', type: 'danger' },
}

/** 违纪状态文案 */
export const DISCIPLINE_STATUS_LABEL: Record<DisciplineStatus, string> = {
  PENDING: '待处理',
  ACKNOWLEDGED: '已查看',
  DISMISSED: '已忽略',
  WAIVED: '已豁免',
}
