import { get, post } from './request'
import type { HoldingItem, DashboardSummary } from '@/types'

/** 查询当前持仓列表 */
export function getHoldings() {
  return get<HoldingItem[]>('/holdings')
}

/** 查询单只股票持仓 */
export function getHoldingByCode(stockCode: string) {
  return get<HoldingItem>(`/holdings/${stockCode}`)
}

/** 仪表盘聚合数据 */
export function getDashboardSummary() {
  return get<DashboardSummary>('/dashboard/summary')
}

/** 同步所有持仓股票实时价格 */
export function syncStockPrices() {
  return post<{ message: string; results: any[] }>('/holdings/sync-price', {})
}

/** 查询股票持仓详情（含交易记录、轮次信息、最高盈利、跌落） */
export function getHoldingDetail(stockCode: string) {
  return get<any>(`/holdings/${stockCode}/detail`)
}
