/**
 * 战法管理常量
 * 与后端 src/constants/assessmentStrategies.ts 的 BUILTIN_STRATEGY_KEYS 保持同步
 */
import type { StrategyTestRuleType } from '@/types/strategy'

/**
 * 内置战法维度键清单（strategies.strategy_key，迁移 118 播种）
 * 受保护规则：strategy_key 不可改、不可删除，信号由系统内置计算；可启停
 */
export const BUILTIN_STRATEGY_KEYS = ['pullbackLine', 'ma3ma8', 'macd', 'macdFast', 'obv', 'rsi'] as const

export type BuiltinStrategyKey = (typeof BUILTIN_STRATEGY_KEYS)[number]

/** 判断维度键是否为内置战法 */
export function isBuiltinStrategyKey(key: string): boolean {
  return (BUILTIN_STRATEGY_KEYS as readonly string[]).includes(key)
}

/* ==================== 战法测试规则 ==================== */

export interface StrategyTestRuleOption {
  value: StrategyTestRuleType
  label: string
  group: 'indicator' | 'condition'
}

export const STRATEGY_TEST_RULE_OPTIONS: StrategyTestRuleOption[] = [
  { value: 'direction_follow', label: '内置方向信号', group: 'indicator' },
  { value: 'ma_cross', label: '均线交叉', group: 'indicator' },
  { value: 'macd_cross', label: 'MACD 交叉', group: 'indicator' },
  { value: 'rsi_threshold', label: 'RSI 阈值', group: 'indicator' },
  { value: 'obv_cross', label: 'OBV 交叉', group: 'indicator' },
  { value: 'price_breakout', label: '价格突破', group: 'indicator' },
  { value: 'grid', label: '网格条件单', group: 'condition' },
  { value: 'tp_sl', label: '止盈止损', group: 'condition' },
  { value: 'pullback_sell', label: '回落卖出', group: 'condition' },
  { value: 'dip_buy', label: '反弹买入', group: 'condition' },
  { value: 'rise_sell', label: '上涨卖出', group: 'condition' },
]

export interface StrategyTestRuleParamDef {
  key: string
  label: string
  default: number
  min?: number
  max?: number
  step?: number
}

/** 规则参数表单定义（生成默认值与输入框） */
export const STRATEGY_TEST_RULE_PARAM_DEFS: Record<StrategyTestRuleType, StrategyTestRuleParamDef[]> = {
  direction_follow: [],
  ma_cross: [
    { key: 'fast', label: '快线', default: 3, min: 1, max: 250 },
    { key: 'slow', label: '慢线', default: 8, min: 2, max: 250 },
  ],
  macd_cross: [
    { key: 'fast', label: '快线', default: 12, min: 1, max: 250 },
    { key: 'slow', label: '慢线', default: 26, min: 2, max: 250 },
    { key: 'signal', label: '信号线', default: 9, min: 1, max: 250 },
  ],
  rsi_threshold: [
    { key: 'period', label: '周期', default: 14, min: 2, max: 250 },
    { key: 'buyBelow', label: '买入阈值', default: 30, min: 1, max: 99 },
    { key: 'sellAbove', label: '卖出阈值', default: 70, min: 1, max: 99 },
  ],
  obv_cross: [{ key: 'maPeriod', label: '均线周期', default: 30, min: 2, max: 250 }],
  price_breakout: [{ key: 'lookback', label: '回看天数', default: 20, min: 2, max: 250 }],
  grid: [
    { key: 'upPct', label: '上涨卖出%', default: 2.2, min: 0.1, max: 50, step: 0.1 },
    { key: 'downPct', label: '下跌买入%', default: 2, min: 0.1, max: 50, step: 0.1 },
    { key: 'buyAmount', label: '单格金额', default: 10000, min: 100, max: 10000000, step: 100 },
    { key: 'sellRatio', label: '卖出比例', default: 0.25, min: 0.01, max: 1, step: 0.01 },
  ],
  tp_sl: [
    { key: 'takeProfitPct', label: '止盈%', default: 10, min: 0.1, max: 200, step: 0.1 },
    { key: 'stopLossPct', label: '止损%', default: 5, min: 0.1, max: 100, step: 0.1 },
  ],
  pullback_sell: [
    { key: 'pullbackPct', label: '回落%', default: 5, min: 0.1, max: 100, step: 0.1 },
    { key: 'peakLookback', label: '峰值回看', default: 20, min: 2, max: 250 },
  ],
  dip_buy: [{ key: 'dipPct', label: '回调%', default: 5, min: 0.1, max: 100, step: 0.1 }],
  rise_sell: [{ key: 'risePct', label: '上涨%', default: 5, min: 0.1, max: 100, step: 0.1 }],
}

export function isConditionRuleType(value: string): boolean {
  return ['grid', 'tp_sl', 'pullback_sell', 'dip_buy', 'rise_sell'].includes(value)
}
