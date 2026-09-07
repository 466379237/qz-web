import { get } from './request'

/** 单根K线数据结构（东方财富日K） */
export interface StockKline {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
  amount: number
}

/** 获取股票历史K线（东方财富，日K OHLC，供蜡烛图展示） */
export function getStockKline(stockCode: string, limit = 120) {
  return get<{ stockCode: string; klines: StockKline[] }>(`/holdings/kline/${stockCode}`, { limit })
}

/** 筹码价格档 */
export interface ChipBin {
  /** 档位中心价（元） */
  price: number
  /** 该档筹码量（股） */
  shares: number
  /** 是否获利盘（档位价 ≤ 现价） */
  isProfit: boolean
}

/** 筹码分布估算结果 */
export interface ChipDistribution {
  bins: ChipBin[]
  currentPrice: number
  /** 获利比例 % */
  profitRatio: number
  /** 加权平均成本（元） */
  avgCost: number
  /** 主峰价位（元） */
  peakPrice: number
  /** 主峰 ±5% 区间 [下沿, 上沿] */
  peakRange: [number, number]
  /** 90% 筹码成本区间宽度 / 现价（集中度 %，越小越集中） */
  concentration90: number
  costLow90: number
  costHigh90: number
}

/** 筹码阶段 */
export type ChipStageKey = 'BUILD' | 'PUMP' | 'WASH' | 'BREAK' | 'EXIT' | 'WATCH'

/** 阶段判断结果 */
export interface ChipStage {
  stage: ChipStageKey
  /** 中文标签：建仓/拉升/洗盘/破位/出货/观望 */
  label: string
  /** 命中的关键依据（≤3 条） */
  reasons: string[]
  metrics: {
    profitRatio: number
    avgCost: number
    concentration90: number
    posInRange: number
    volRatio20: number
    avgTurnoverPct: number
    peakShiftBins: number
  }
}

/** 筹码概览（数据缺失时 data 为 null） */
export interface ChipOverview {
  code: string
  floatShares: number
  windowDays: number
  distribution: ChipDistribution
  stage: ChipStage | null
}

/** 筹码历史快照（含股东户数；snapshotDate=交易日） */
export interface ChipSnapshot {
  snapshotDate: string
  windowDays: number
  floatShares: number | null
  currentPrice: number | null
  avgCost: number | null
  peakPrice: number | null
  profitRatio: number | null
  concentration90: number | null
  costLow90: number | null
  costHigh90: number | null
  stage: ChipStage | null
  distribution: ChipDistribution
  /** 股东户数（东财最新披露期） */
  holderNum: number | null
  /** 股东户数较上期增减 */
  holderNumChange: number | null
  /** 股东户数环比 %（负=筹码集中） */
  holderNumRatio: number | null
  /** 股东户数统计截止日 YYYY-MM-DD */
  holderDataDate: string | null
}

/** 获取股票筹码分布估算 + 阶段判断（后端三角分布衰减算法） */
export function getChipDistribution(stockCode: string, days?: number) {
  return get<ChipOverview | null>(`/holdings/chip-distribution/${stockCode}`, days ? { days } : undefined)
}

/** 获取某股票历史筹码快照列表（snapshot_date 倒序，含股东户数与完整分布） */
export function getChipDistributionHistory(stockCode: string, limit = 20) {
  return get<{ code: string; list: ChipSnapshot[] }>(`/holdings/chip-distribution/history/${stockCode}`, { limit })
}
