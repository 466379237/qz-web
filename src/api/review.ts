import { get, post, put as putReq, del } from './request'
import type { ReviewRecord, CreateReviewDto, UpdateReviewDto, UpdateHoldingNoteDto, SavePersonalReviewsDto, PaginatedData } from '@/types'

/** 查询复盘列表 */
export function getReviewList(params?: Record<string, any>) {
  return get<PaginatedData<ReviewRecord>>('/reviews', params)
}

/** 获取复盘详情 */
export function getReviewDetail(id: number) {
  return get<ReviewRecord>(`/reviews/${id}`)
}

/** 创建复盘 */
export function createReview(data: CreateReviewDto) {
  return post<ReviewRecord>('/reviews', data)
}

/** 更新复盘 */
export function updateReview(id: number, data: UpdateReviewDto) {
  return putReq<ReviewRecord>(`/reviews/${id}`, data)
}

/** 删除复盘 */
export function deleteReview(id: number) {
  return del<{ id: number; deletedAt: string }>(`/reviews/${id}`)
}

/** 完成个人复盘，保存所有笔记 */
export function completePersonalReview(id: number, data: SavePersonalReviewsDto) {
  return post<ReviewRecord>(`/reviews/${id}/personal-complete`, data)
}

/** 触发AI复盘完成 */
export function completeReview(id: number) {
  return post<ReviewRecord>(`/reviews/${id}/complete`, {})
}

/** 更新持股明细笔记 */
export function updateHoldingNote(holdingId: number, data: UpdateHoldingNoteDto) {
  return putReq<ReviewRecord>(`/reviews/holdings/${holdingId}/note`, data)
}

/** 保存单只持股的个人复盘信息（笔记 + 标记为草稿） */
export function saveHoldingReview(holdingId: number, data: { personalNote: string }) {
  return post(`/reviews/holdings/${holdingId}/save-personal-review`, data)
}

/** 批量完成所有持股复盘（DRAFT → COMPLETED） */
export function batchCompleteHoldings(reviewId: number) {
  return putReq(`/reviews/${reviewId}/batch-complete-holdings`, {})
}
