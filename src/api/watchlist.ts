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
  /** 关注标识：STOP_LOSS_BREAK=止损破位 */
  watchTag?: string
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
  /** 累计积分（手动调整关注等级时写入，后端同步派生等级） */
  watchScore?: number
}

/** 查询关注列表（withQuote=1 时后端回填实时行情，供关注股票页使用） */
export function getWatchlist(params?: { category?: string; status?: string; stockCode?: string; withQuote?: 1 }) {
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

/** 批量添加自选结果（对应后端 SelfSelectAddResult） */
export interface EmFavoritesAddResult {
  total: number
  successCount: number
  failCount: number
  results: Array<{ code: string; name: string; success: boolean; message: string }>
}

/**
 * 批量添加股票到东方财富自选（公共接口）
 * 对应后端 POST /api/v1/mx/self-select，入参为通用股票数组，与关注列表数据源解耦
 */
export function addStocksToEmFavorites(stocks: Array<{ code: string; name?: string }>) {
  return post<EmFavoritesAddResult>('/mx/self-select', { stocks })
}
