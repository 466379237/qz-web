import { get, post, put, del } from './request'
import type { StockItem, StockDto, PaginatedData } from '@/types'

/** 分页查询股票列表 */
export function getStocks(params?: Record<string, any>) {
  return get<PaginatedData<StockItem>>('/stocks', params)
}

/** 创建股票 */
export function createStock(data: StockDto) {
  return post<StockItem>('/stocks', data)
}

/** 更新股票 */
export function updateStock(id: number, data: Partial<StockDto>) {
  return put<StockItem>(`/stocks/${id}`, data)
}

/** 删除股票 */
export function deleteStock(id: number) {
  return del<{ id: number }>(`/stocks/${id}`)
}
