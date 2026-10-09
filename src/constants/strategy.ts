/**
 * 战法管理常量
 * 与后端 src/constants/assessmentStrategies.ts 的 BUILTIN_STRATEGY_KEYS 保持同步
 */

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
