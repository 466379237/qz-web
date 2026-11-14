import { get, post, put, patch, del } from './request'
import type {
  PreTradeReviewItemPayload,
  PreTradeReviewListResult,
  PreTradeReviewReadResult,
  PreTradeReviewSession,
  PreTradeReviewStatus,
} from '@/types/preTradeReview'

/** 查询当前用户的复习状态（服务端判定交易日/时段/已读） */
export function getPreTradeReviewStatus() {
  return get<PreTradeReviewStatus>('/pre-trade-reviews/status')
}

/** 确认已复习（幂等） */
export function confirmPreTradeReview(data: {
  tradeDate: string
  session: PreTradeReviewSession
  contentVersion: number
}) {
  return post<PreTradeReviewReadResult>('/pre-trade-reviews/read', data)
}

/** 维护页列表（所有登录用户可读） */
export function getPreTradeReviewItems(params: Record<string, any>) {
  return get<PreTradeReviewListResult>('/pre-trade-reviews/items', params)
}

/** 新增内容（仅 SUPER_ADMIN） */
export function createPreTradeReviewItem(data: PreTradeReviewItemPayload) {
  return post<{ id: number; contentVersion: number }>('/pre-trade-reviews/items', data)
}

/** 修改内容（仅 SUPER_ADMIN） */
export function updatePreTradeReviewItem(id: number, data: PreTradeReviewItemPayload) {
  return put<{ id: number; contentVersion: number }>(`/pre-trade-reviews/items/${id}`, data)
}

/** 启用/停用（仅 SUPER_ADMIN） */
export function togglePreTradeReviewItem(id: number) {
  return patch<{ id: number; enabled: boolean; contentVersion: number }>(
    `/pre-trade-reviews/items/${id}/toggle`,
    {},
  )
}

/** 软删除（仅 SUPER_ADMIN） */
export function deletePreTradeReviewItem(id: number) {
  return del<{ id: number; contentVersion: number }>(`/pre-trade-reviews/items/${id}`)
}
