/**
 * 条件单统一值的场景出口：只做「统一值 → 各场景 DTO」的形状转换。
 *
 * 为什么单独放：组件不认识任何后端 DTO，新增场景只加一个函数，
 * 不再出现「复盘改一份、训练改一份、聊天改一份」的字段漂移。
 * 所有字段名以 conditionOrderSchema 为准（DoT triggerParams 口径）。
 */
import type { ConditionOrderValues, ConditionMode } from '@/constants/conditionOrderSchema'

/** 复盘落库草稿（与 reviews/composables/useConditionOrders 的 ConditionOrderDraft 同形） */
export interface ReviewConditionDraft {
  triggerMode: Exclude<ConditionMode, 'RISE_SELL'>
  direction: 'SELL_FIRST' | 'BUY_FIRST'
  openPrice: number
  openQty: number
  triggerParams: Record<string, any>
  note?: string
}

/** 训练建单 DTO（与 types/training.ts 的 CreateTrainingOrderDto 同形） */
export interface TrainingConditionDto {
  mode: 'grid' | 'tp_sl' | 'pullback_sell' | 'dip_buy'
  qty: number
  validDays: number
  params: Record<string, any>
}

/** 模式：统一大写 → 训练小写 */
export const CONDITION_MODE_TO_TRAINING: Record<ConditionMode, TrainingConditionDto['mode']> = {
  GRID: 'grid',
  TP_SL: 'tp_sl',
  PULLBACK_SELL: 'pullback_sell',
  DIP_BUY: 'dip_buy',
}

/** 模式：统一大写 → DoT（当前同名，保留映射便于后续枚举调整） */
export const CONDITION_MODE_TO_DOT: Record<ConditionMode, ConditionMode> = {
  GRID: 'GRID',
  TP_SL: 'TP_SL',
  PULLBACK_SELL: 'PULLBACK_SELL',
  DIP_BUY: 'DIP_BUY',
}

/** 方向：反弹买入/网格先买，其余先卖（与旧复盘表单口径一致） */
function directionOf(mode: ConditionMode): 'SELL_FIRST' | 'BUY_FIRST' {
  return mode === 'DIP_BUY' || mode === 'GRID' ? 'BUY_FIRST' : 'SELL_FIRST'
}

/** 首腿价：网格/止盈止损用基准价，其余用监控价 */
function openPriceOf(values: ConditionOrderValues): number {
  const p = values.params as Record<string, any>
  return Number(p.basePrice ?? p.monitorPrice) || 0
}

/**
 * 复盘出口：补 direction / openPrice / openQty / note。
 * 触发参数完整保留在 triggerParams，后端 normalizeTriggerParams 会再规范化一次。
 */
export function toReviewDraft(values: ConditionOrderValues): ReviewConditionDraft {
  return {
    triggerMode: CONDITION_MODE_TO_DOT[values.mode],
    direction: directionOf(values.mode),
    openPrice: openPriceOf(values),
    openQty: values.qty,
    triggerParams: {
      ...(values.params as Record<string, any>),
      validDays: values.validDays,
    },
    note: values.note,
  }
}

/**
 * 训练出口：模式转小写、qty 提到顶层、validDays 提到顶层。
 * 网格额外补 stepValue（旧订单兜底字段，后端 buildOrderPayload 会读取）。
 */
export function toTrainingDto(values: ConditionOrderValues): TrainingConditionDto {
  const params: Record<string, any> = { ...(values.params as Record<string, any>) }
  if (values.mode === 'GRID' && params.stepValue === undefined) {
    params.stepValue = Number(params.riseStepValue) || 0
  }
  return {
    mode: CONDITION_MODE_TO_TRAINING[values.mode],
    qty: values.qty,
    validDays: values.validDays,
    params,
  }
}

/**
 * 聊天出口：产出写节点真正消费的 triggerParams 对象，不再平铺 40 个条件单字段。
 *
 * 调用方把基础字段（stockCode/direction/openPrice/openQty/openTime/note）
 * 与本函数结果合并成一条 record；triggerParams 由 chat 写节点透传给
 * normalizeDoTDraft → normalizeTriggerParams 落库。
 */
export function toChatPayload(values: ConditionOrderValues): Record<string, any> {
  return {
    triggerMode: CONDITION_MODE_TO_DOT[values.mode],
    triggerParams: {
      ...(values.params as Record<string, any>),
      validDays: values.validDays,
    },
    note: values.note,
  }
}

/** 聊天内嵌组件回写：把扁平字段转成 record 形态（供 DynamicConfirmCard 合并） */
export function flatToChatRecord(
  flat: Record<string, any>,
  base: Record<string, any> = {},
): Record<string, any> {
  const mode = String(flat.mode || base.triggerMode || '') as ConditionMode
  const params: Record<string, any> = {}
  for (const [key, value] of Object.entries(flat || {})) {
    if (key === 'mode' || key === 'qty' || key === 'validDays' || key === 'note') continue
    if (value === undefined || value === null || value === '') continue
    params[key] = value
  }
  params.validDays = Number(flat.validDays ?? base.validDays ?? 5)
  return {
    ...base,
    triggerMode: CONDITION_MODE_TO_DOT[mode] ?? mode,
    triggerParams: params,
    qty: Number(flat.qty ?? base.qty ?? 100),
    note: flat.note ?? base.note,
  }
}
