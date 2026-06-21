import { get, post, put as putReq, del } from './request'
import type { WatchlistItem, ChannelGrouped, PromoteDto, PromoteResult } from '@/types'

/** 查询关注列表 */
export function getWatchlist(status?: string, stockCode?: string) {
  return get<WatchlistItem[]>('/watchlist', { status, stockCode })
}

/** 添加关注 */
export function createWatchlist(data: Partial<WatchlistItem>) {
  return post<WatchlistItem>('/watchlist', data)
}

/** 编辑关注 */
export function updateWatchlist(id: number, data: Partial<WatchlistItem>) {
  return putReq<WatchlistItem>(`/watchlist/${id}`, data)
}

/** 删除关注 */
export function deleteWatchlist(id: number) {
  return del<{ id: number; deletedAt: string }>(`/watchlist/${id}`)
}

/** 关注转持有 */
export function promoteToHolding(id: number, data: PromoteDto) {
  return post<PromoteResult>(`/watchlist/${id}/promote`, data)
}

/** 频道分组查询 */
export function getChannelGrouped() {
  return get<ChannelGrouped>('/channels/grouped')
}
