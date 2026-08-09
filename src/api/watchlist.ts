import { get, post, put, del } from './request'
import type { WatchlistItem } from '@/types'

/** 创建关注请求 */
export interface CreateWatchlistDto {
  stockCode: string
  stockName: string
  source?: 'SIGNAL' | 'MANUAL'
  sourceChannel?: string
  sourceSignalId?: number
  note?: string
  dkStatus?: string
  bollStatus?: string
  aiSummary?: string
  aiRaw?: string
  evaluatedAt?: string
}

/** 更新关注请求 */
export interface UpdateWatchlistDto {
  stockName?: string
  note?: string
  status?: string
  dkStatus?: string
  bollStatus?: string
  aiSummary?: string
  aiRaw?: string
  evaluatedAt?: string
}

/** 查询关注列表 */
export function getWatchlist(params?: { status?: string; stockCode?: string }) {
  return get<WatchlistItem[]>('/watchlist', params)
}

/** 添加关注 */
export function createWatchlist(data: CreateWatchlistDto) {
  return post('/watchlist', data)
}

/** 更新关注 */
export function updateWatchlist(id: number, data: UpdateWatchlistDto) {
  return put(`/watchlist/${id}`, data)
}

/** 删除关注 */
export function deleteWatchlist(id: number) {
  return del(`/watchlist/${id}`)
}
