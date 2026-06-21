import { get, put, post as postReq, del } from './request'
import type { SignalItem, SignalSource, PaginatedData } from '@/types'

/** 查询信号列表（分页） */
export function getSignals(params?: Record<string, any>) {
  return get<PaginatedData<SignalItem>>('/signals', params)
}

/** 触发信号 */
export function triggerSignal(id: number, tradeId?: number) {
  return put<SignalItem>(`/signals/${id}/trigger`, { tradeId })
}

/* ---------- 信号来源 ---------- */

/** 查询信号来源列表 */
export function getSignalSources() {
  return get<SignalSource[]>('/signalSources')
}

/** 新增信号来源 */
export function createSignalSource(data: Partial<SignalSource>) {
  return postReq<SignalSource>('/signalSources', data)
}

/** 修改信号来源 */
export function updateSignalSource(id: number, data: Partial<SignalSource>) {
  return put<SignalSource>(`/signalSources/${id}`, data)
}

/** 删除信号来源 */
export function deleteSignalSource(id: number) {
  return del<{ id: number; deletedAt: string }>(`/signalSources/${id}`)
}
