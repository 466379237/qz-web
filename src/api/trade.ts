import { get, post, put, del } from './request'
import type { TradeItem, TradeDto, PaginatedData } from '@/types'

/** 查询交易记录列表（分页） */
export function getTrades(params?: Record<string, any>) {
  return get<PaginatedData<TradeItem>>('/trades', params)
}

/** 手动创建交易 */
export function createTrade(data: TradeDto) {
  return post<TradeItem>('/trades', data)
}

/** 修改交易记录 */
export function updateTrade(id: number, data: Partial<TradeDto>) {
  return put<TradeItem>(`/trades/${id}`, data)
}

/** 逻辑删除交易 */
export function deleteTrade(id: number) {
  return del<{ id: number; deletedAt: string }>(`/trades/${id}`)
}
