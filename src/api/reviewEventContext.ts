/**
 * 复盘关联事件上下文 API
 * 统一 AS_OF/LATEST 视图、手动板块范围和一次批量语义筛选
 */
import { get, put, post } from './request'
import type { ReviewEventContext, ReviewEventView } from '@/types'

/** 查询复盘事件上下文（不触发 LLM；无快照时返回确定性预览 needsScreen=true） */
export function getReviewEventContext(reviewId: number | string, view: ReviewEventView = 'AS_OF') {
  return get<ReviewEventContext>(`/reviews/${reviewId}/event-context`, { view })
}

/** 保存复盘手动板块范围（最多 20 个） */
export function saveReviewEventScope(
  reviewId: number | string,
  manualSectors: Array<{ sectorCode?: string | null; sectorName: string }>,
) {
  return put<{ manualSectors: Array<{ sectorCode: string | null; sectorName: string }>; context: ReviewEventContext }>(
    `/reviews/${reviewId}/event-scope`,
    { manualSectors },
  )
}

/** 执行一次批量语义筛选并保存快照 */
export function screenReviewEventContext(reviewId: number | string, view: ReviewEventView = 'AS_OF') {
  return post<ReviewEventContext>(`/reviews/${reviewId}/event-context/screen`, { view })
}
