/**
 * 股池管理 API
 */
import { get, post, put, del } from './request'
import type { StockPoolItem, StockPoolDto, PaginatedData } from '@/types'

/** 查询股池列表（分页） */
export function getStockPoolList(params?: Record<string, any>) {
  return get<PaginatedData<StockPoolItem>>('/stockPool', params)
}

/** 创建股池记录 */
export function createStockPool(data: StockPoolDto) {
  return post<StockPoolItem>('/stockPool', data)
}

/** 更新股池记录 */
export function updateStockPool(id: number, data: Partial<StockPoolDto>) {
  return put<StockPoolItem>(`/stockPool/${id}`, data)
}

/** 删除股池记录 */
export function deleteStockPool(id: number) {
  return del<{ id: number }>(`/stockPool/${id}`)
}
