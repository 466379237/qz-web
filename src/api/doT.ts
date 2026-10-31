import { get, post, put, patch, del } from './request'
import type { ApiResponse } from '@/types'
import type {
  DoTConfigResult,
  DoTCreatePayload,
  DoTListQuery,
  DoTListResult,
  DoTMarkConditionPayload,
  DoTMarkConditionResult,
  DoTRecordDetail,
  DoTStats,
  DoTAddFillPayload,
  DoTWatchCreatePayload,
  DoTWatchCreateResult,
  DoTWatchListResult,
  DoTWatchUpdatePayload,
  DoTWatchItem,
} from '@/types/doT'

/**
 * 日内做T API（P0）
 * 统一走 request.ts 封装：401 由拦截器跳登录、网络错误由拦截器提示；
 * 业务错误（code 1001/1005/2001）由调用方通过 doTErrorMessage 转成人话。
 */

const BASE = '/do-t'

/** 配置回显（费率/阈值，区分 DB 值与默认值） */
export function getDoTSettings(): Promise<ApiResponse<DoTConfigResult>> {
  return get<DoTConfigResult>(`${BASE}/settings`)
}

/** 分页列表（服务端分页；后端显式瘦投影） */
export function getDoTRecords(query?: DoTListQuery): Promise<ApiResponse<DoTListResult>> {
  return get<DoTListResult>(`${BASE}/records`, query as Record<string, any> | undefined)
}

/** 统计摘要 */
export function getDoTStats(query?: DoTListQuery): Promise<ApiResponse<DoTStats>> {
  return get<DoTStats>(`${BASE}/stats`, query as Record<string, any> | undefined)
}

/** 详情（首腿 + 成交明细 + 条件单流水） */
export function getDoTRecordDetail(id: number): Promise<ApiResponse<DoTRecordDetail>> {
  return get<DoTRecordDetail>(`${BASE}/records/${id}`)
}

/** 创建首腿记录（幂等：重复提交后端返回 duplicated=true） */
export function createDoTRecord(data: DoTCreatePayload): Promise<ApiResponse<DoTRecordDetail>> {
  return post<DoTRecordDetail>(`${BASE}/records`, data)
}

/** 编辑首腿 */
export function updateDoTRecord(id: number, data: DoTCreatePayload): Promise<ApiResponse<DoTRecordDetail>> {
  return put<DoTRecordDetail>(`${BASE}/records/${id}`, data)
}

/** 软删除 */
export function deleteDoTRecord(id: number): Promise<ApiResponse<{ id: number; deletedAt: string }>> {
  return del<{ id: number; deletedAt: string }>(`${BASE}/records/${id}`)
}

/** 登记第二腿（分笔） */
export function addDoTFill(id: number, data: DoTAddFillPayload): Promise<ApiResponse<DoTRecordDetail>> {
  return post<DoTRecordDetail>(`${BASE}/records/${id}/fills`, data)
}

/** 删除某笔第二腿（重算主表） */
export function removeDoTFill(id: number, fillId: number): Promise<ApiResponse<DoTRecordDetail>> {
  return del<DoTRecordDetail>(`${BASE}/records/${id}/fills/${fillId}`)
}

/** 结束未完成记录（P0 仅 ABANDONED） */
export function closeDoTRecord(
  id: number,
  data: { mode: 'ABANDONED'; price?: number },
): Promise<ApiResponse<DoTRecordDetail>> {
  return post<DoTRecordDetail>(`${BASE}/records/${id}/close`, data)
}

/** 单条/批量标记条件单（整批事务） */
export function markDoTConditionOrder(
  data: DoTMarkConditionPayload,
): Promise<ApiResponse<DoTMarkConditionResult>> {
  return patch<DoTMarkConditionResult>(`${BASE}/records/condition-order`, data)
}

/* ==================== 做T 监听名单（「准备做T」股票，P0 只落数据） ==================== */

/** 监听名单（含上限，前端展示 n/max） */
export function getDoTWatchlist(): Promise<ApiResponse<DoTWatchListResult>> {
  return get<DoTWatchListResult>(`${BASE}/watchlist`)
}

/** 添加监听（重复代码后端幂等返回 duplicated=true） */
export function addDoTWatch(data: DoTWatchCreatePayload): Promise<ApiResponse<DoTWatchCreateResult>> {
  return post<DoTWatchCreateResult>(`${BASE}/watchlist`, data)
}

/** 改备注 / 目标买入价 */
export function updateDoTWatch(id: number, data: DoTWatchUpdatePayload): Promise<ApiResponse<{ item: DoTWatchItem }>> {
  return patch<{ item: DoTWatchItem }>(`${BASE}/watchlist/${id}`, data)
}

/** 移除监听（软删，重新添加会恢复原行） */
export function deleteDoTWatch(id: number): Promise<ApiResponse<{ id: number; deletedAt: string }>> {
  return del<{ id: number; deletedAt: string }>(`${BASE}/watchlist/${id}`)
}
