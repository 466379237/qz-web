import { get, del } from './request'
import type { SmsRecord, PaginatedData } from '@/types'

/** 查询短信列表（分页） */
export function getSmsList(params?: Record<string, any>) {
  return get<PaginatedData<SmsRecord>>('/sms', params)
}

/** 查询单条短信详情 */
export function getSmsDetail(id: number) {
  return get<SmsRecord>(`/sms/${id}`)
}

/** 逻辑删除短信 */
export function deleteSms(id: number) {
  return del<{ id: number; deletedAt: string }>(`/sms/${id}`)
}
