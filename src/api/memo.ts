import { get, post, put as putReq, del } from './request'
import type { Memo, MemoAction, MemoDto, MemoRuleType, PaginatedData } from '@/types'

/**
 * 备忘录 API
 * 对应后端 /api/v1/memos（记录可能影响股票交易的事件；复盘时按相关性注入智能体）
 */

/** 查询备忘列表（priority/ruleType/month/action 过滤，keyword 匹配标题/内容/股票/板块） */
export function getMemos(params?: MemoListParams) {
  return get<PaginatedData<Memo>>('/memos', params)
}

/** 备忘录列表筛选参数（空值不传，由后端返回全部） */
export interface MemoListParams {
  page?: number
  pageSize?: number
  priority?: 1 | 2 | 3
  ruleType?: MemoRuleType
  /** 适用月份（1-12） */
  month?: number
  action?: MemoAction
  keyword?: string
}

/** 新建备忘 */
export function createMemo(data: MemoDto) {
  return post<Memo>('/memos', data)
}

/** 编辑备忘 */
export function updateMemo(id: number, data: Partial<MemoDto>) {
  return putReq<Memo>(`/memos/${id}`, data)
}

/** 删除备忘 */
export function deleteMemo(id: number) {
  return del<{ id: number }>(`/memos/${id}`)
}