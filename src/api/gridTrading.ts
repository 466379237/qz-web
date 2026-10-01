import { get } from './request'

/** 网格监控信号类型：buy=即将买入，sell=即将卖出 */
export type GridTriggerType = 'buy' | 'sell'

/** 单只被监控股票的信号 */
export interface GridSignalItem {
  stockCode: string
  stockName: string
  /** 监控最新价 */
  price: number | null
  /** 即将买入价 */
  nextBuyPrice: number | null
  /** 即将卖出价 */
  nextSellPrice: number | null
  /** 实时价与即将买入价价差百分比 */
  buyDiffPct: number | null
  /** 实时价与即将卖出价价差百分比 */
  sellDiffPct: number | null
  triggers: GridTriggerType[]
}

/** 网格监控返回结构 */
export interface GridSignalsData {
  checkedAt: string | null
  monitored: GridSignalItem[]
  summary: { monitoredCount: number; buyCount: number; sellCount: number }
}

/**
 * 查询当前用户网格监控信号
 * @param triggerOnly 默认 true 仅返回触发信号；传 false 返回全部监控标的
 */
export function getGridMonitorSignals(triggerOnly = true) {
  return get<GridSignalsData>(
    `/grid-trading-monitor/signals${triggerOnly ? '' : '?triggerOnly=0'}`,
  )
}