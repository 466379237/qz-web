/**
 * 战法管理类型定义
 * strategies 表为 AI 战法维度唯一事实来源（38战法/回跌线套餐为内置战法）
 */

/** 契约字段类型 */
export type StrategyFieldType = 'number' | 'string' | 'bool'

/** 契约字段定义（输入/输出字段通用） */
export interface StrategyField {
  /** 字段名（英文键，输出字段的 name 即统一契约 values 的键） */
  name: string
  /** 显示名（中文） */
  label: string
  /** 字段类型 */
  type: StrategyFieldType
  /** 字段说明 */
  desc?: string
}

/** 战法条目（indicators 后端返回 JSON 字符串，此处为已解析数组） */
export interface StrategyItem {
  id: number
  /** 维度键：内置 pullbackLine/ma3ma8；自建 strategy_<自定义> */
  strategyKey: string
  /** 战法名称（即 AI 面板维度显示名） */
  strategyName: string
  description?: string | null
  /** 关键指标名列表 */
  indicators: string[]
  /** 输入字段契约 */
  inputFields: StrategyField[]
  /** 输出字段契约 */
  outputFields: StrategyField[]
  /** 契约备注大文本 */
  contractNote?: string | null
  /** 是否启用：停用 = AI 维度整体下线 */
  enabled: boolean
  sort: number
  createdAt: string
  updatedAt: string
}

/** 战法绩效统计（实时聚合 trading_rounds） */
export interface StrategyPerformanceItem {
  strategyId: number
  strategyKey: string
  strategyName: string
  enabled: boolean
  /** 归因轮次总数（含进行中） */
  roundCount: number
  /** 已平仓轮次数 */
  closedRoundCount: number
  /** 总利润金额（盈利轮次之和，正数） */
  totalProfitAmount: number
  /** 总亏损金额（亏损轮次之和，负数） */
  totalLossAmount: number
  /** 胜率（百分比） */
  winRate: number
  /** 盈亏比（平均盈利 / |平均亏损|，无亏损轮次时为 null） */
  profitLossRatio: number | null
}

/** 新增/编辑战法请求 */
export interface StrategyDto {
  strategyName: string
  description?: string
  indicators?: string[]
  /** 输入字段契约（内置战法受保护不可改） */
  inputFields?: StrategyField[]
  /** 输出字段契约（内置战法受保护不可改） */
  outputFields?: StrategyField[]
  /** 契约备注大文本 */
  contractNote?: string
  sort?: number
}
