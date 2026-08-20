/**
 * 渠道商管理 API
 * 渠道商 CRUD + 启停 + 渠道商股票 CRUD + 纳入关注股票
 */
import { get, post, put, del, patch } from './request'
import type {
  ChannelItem,
  ChannelStockItem,
  ChannelDto,
  ChannelStockDto,
  ChannelPromoteResult,
  ChannelPromoteBatchResult,
  PaginatedData,
} from '@/types'

/** 分页查询渠道商 */
export function getChannelList(params?: Record<string, any>) {
  return get<PaginatedData<ChannelItem>>('/channels', params)
}

/** 渠道商详情 */
export function getChannelById(id: number) {
  return get<ChannelItem>(`/channels/${id}`)
}

/** 创建渠道商 */
export function createChannel(data: ChannelDto) {
  return post<ChannelItem>('/channels', data)
}

/** 更新渠道商 */
export function updateChannel(id: number, data: Partial<ChannelDto>) {
  return put<ChannelItem>(`/channels/${id}`, data)
}

/** 删除渠道商 */
export function deleteChannel(id: number) {
  return del<{ id: number }>(`/channels/${id}`)
}

/** 启停渠道商 */
export function toggleChannel(id: number) {
  return patch<{ id: number; enabled: boolean }>(`/channels/${id}/toggle`)
}

/** 渠道商股票列表 */
export function getChannelStocks(channelId: number) {
  return get<ChannelStockItem[]>(`/channels/${channelId}/stocks`)
}

/** 添加渠道商股票 */
export function addChannelStock(channelId: number, data: ChannelStockDto) {
  return post<ChannelStockItem>(`/channels/${channelId}/stocks`, data)
}

/** 更新渠道商股票 */
export function updateChannelStock(channelId: number, stockId: number, data: Partial<ChannelStockDto>) {
  return put<ChannelStockItem>(`/channels/${channelId}/stocks/${stockId}`, data)
}

/** 删除渠道商股票 */
export function deleteChannelStock(channelId: number, stockId: number) {
  return del<{ id: number }>(`/channels/${channelId}/stocks/${stockId}`)
}

/** 纳入关注股票（单条） */
export function promoteChannelStock(channelId: number, stockId: number) {
  return post<ChannelPromoteResult>(`/channels/${channelId}/stocks/${stockId}/promote`)
}

/** 批量纳入关注股票 */
export function promoteChannelStockBatch(channelId: number, ids: number[]) {
  return post<ChannelPromoteBatchResult>(`/channels/${channelId}/stocks/promote-batch`, { ids })
}
