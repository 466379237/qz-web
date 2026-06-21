import { get } from './request'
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
