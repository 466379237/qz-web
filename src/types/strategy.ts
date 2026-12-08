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

/* ==================== 战法测试 ==================== */

/** 测试规则：指标规则 + 条件单规则 */
export type StrategyTestRuleType =
  | 'direction_follow'
  | 'ma_cross'
  | 'macd_cross'
  | 'rsi_threshold'
  | 'obv_cross'
  | 'price_breakout'
  | 'grid'
  | 'tp_sl'
  | 'pullback_sell'
  | 'dip_buy'
  | 'rise_sell'

/** 测试模版（股票 + 时间 + 金额 + 规则） */
export interface StrategyTestTemplate {
  id: number
  uuid: string
  strategyId: number
  name: string
  stockCode: string
  stockName: string
  start: string
  end: string
  initialCash: number
  orderAmount: number
  ruleType: StrategyTestRuleType | null
  ruleParams: Record<string, any>
  isDefault: boolean
  lastResult: StrategyTestResult | null
  lastRunAt: string | null
  createdAt: string
  updatedAt: string
}

/** 新增/编辑测试模版请求 */
export interface StrategyTestTemplateDto {
  name?: string
  stockCode: string
  stockName?: string
  start: string
  end: string
  initialCash: number
  orderAmount: number
  ruleType?: StrategyTestRuleType | null
  ruleParams?: Record<string, any>
  isDefault?: boolean
}

/** 测试指标 */
export interface StrategyTestMetrics {
  initialCash: number
  finalEquity: number
  profit: number
  profitRate: number
  maxDrawdownAmount: number
  maxDrawdownRate: number
  maxLoss: number
  tradeCount: number
  winRate: number
  feeTotal: number
  /** 回测结束时持仓股数 */
  finalPosition: number
  /** 期末持仓市值 */
  finalPositionValue: number
  performanceMs: number
}

export interface StrategyTestTrade {
  signalDate: string
  fillDate: string
  side: 'BUY' | 'SELL'
  price: number
  qty: number
  amount: number
  fee: number
  pnl: number
  reason: string
}

/** 单战法测试结果 */
export interface StrategyTestResult {
  strategyId: number
  strategyKey: string
  strategyName: string
  ruleType: StrategyTestRuleType
  ruleLabel: string
  ruleParams: Record<string, any>
  stockCode: string
  stockName: string
  start: string
  end: string
  metrics: StrategyTestMetrics
  equityCurve: Array<{ date: string; equity: number }>
  priceCurve: Array<{ date: string; close: number }>
  positionCurve: Array<{ date: string; position: number }>
  trades: StrategyTestTrade[]
  warnings: string[]
  templateId?: number
}

/** 多战法批量对比结果 */
export interface StrategyTestCompareResult {
  template: {
    stockCode: string
    stockName?: string
    start: string
    end: string
    initialCash: number
    orderAmount: number
  }
  performanceMs: number
  results: StrategyTestResult[]
  priceCurve: Array<{ date: string; close: number }>
  failed?: Array<{ strategyId: number; strategyName: string; message: string }>
  warnings: string[]
}

/** SSE 事件：行情加载完成 */
export interface StrategyTestStreamMeta {
  total: number
  template: StrategyTestTemplateDto
  priceCurve: Array<{ date: string; close: number }>
  warnings: string[]
}

/** SSE 事件：开始执行某个策略 */
export interface StrategyTestStreamStart {
  index: number
  total: number
  strategyId: number
  strategyName: string
}

/** SSE 事件：单个策略失败/跳过 */
export interface StrategyTestStreamError {
  strategyId: number
  strategyName: string
  message: string
}

/** SSE 事件：全部结束 */
export interface StrategyTestStreamDone {
  performanceMs: number
  results: StrategyTestResult[]
  failed: StrategyTestStreamError[]
  warnings: string[]
}
