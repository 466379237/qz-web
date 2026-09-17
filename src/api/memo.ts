import { get, post, put as putReq, patch, del } from './request'
import type { Memo, MemoDto, PaginatedData } from '@/types'

/**
 * 备忘录 API
 * 对应后端 /api/v1/memos（个人复盘「添加备忘」+ 首页「备忘录」卡片）
 */

/** 查询备忘列表（?isDone=0/1 过滤完成状态，keyword 标题/内容/股票名关键词） */
export function getMemos(params?: Record<string, any>) {
  return get<PaginatedData<Memo>>('/memos', params)
}

/** 新建备忘 */
export function createMemo(data: MemoDto) {
  return post<Memo>('/memos', data)
}

/** 编辑备忘 */
export function updateMemo(id: number, data: Partial<MemoDto>) {
  return putReq<Memo>(`/memos/${id}`, data)
}

/** 翻转备忘完成状态（未完成→已完成 / 已完成→未完成） */
export function toggleMemoDone(id: number) {
  return patch<Memo>(`/memos/${id}/toggle`)
}

/** 删除备忘 */
export function deleteMemo(id: number) {
  return del<{ id: number }>(`/memos/${id}`)
}