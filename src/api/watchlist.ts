import { get } from './request'
import type { WatchlistItem } from '@/types'

/** 查询关注列表 */
export function getWatchlist(params?: { status?: string; stockCode?: string }): Promise<{
  code: number
  data: WatchlistItem[]
  message: string
}> {
  return get('/watchlist', { params })
}
