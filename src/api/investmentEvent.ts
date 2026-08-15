import { get, post, put, del } from './request'
import type {
  InvestmentEvent,
  InvestmentEventListResult,
  InvestmentEventByStockItem,
  CreateInvestmentEventDto,
  UpdateInvestmentEventDto,
  InvestmentEventStatus,
  InvestmentEventLevel,
  InvestmentEventAiEvalStatus,
} from '@/types'

export interface InvestmentEventListParams {
  page?: number
  pageSize?: number
  keyword?: string
  status?: InvestmentEventStatus
  level?: InvestmentEventLevel
  aiEvalStatus?: InvestmentEventAiEvalStatus
}

/** 分页查询关注事件 */
export function getInvestmentEvents(params?: InvestmentEventListParams) {
  return get<InvestmentEventListResult>('/investment/events', params)
}

/** 按股票代码查询关联事件（个人复盘展示事件最新进展） */
export function getEventsByStock(stockCode: string) {
  return get<InvestmentEventByStockItem[]>(`/investment/events/by-stock/${stockCode}`)
}

/** 获取关注事件详情 */
export function getInvestmentEvent(id: number) {
  return get<InvestmentEvent>(`/investment/events/${id}`)
}

/** 创建关注事件 */
export function createInvestmentEvent(data: CreateInvestmentEventDto) {
  return post<InvestmentEvent>('/investment/events', data)
}

/** 更新关注事件 */
export function updateInvestmentEvent(id: number, data: UpdateInvestmentEventDto) {
  return put<InvestmentEvent>(`/investment/events/${id}`, data)
}

/** 删除关注事件 */
export function deleteInvestmentEvent(id: number) {
  return del(`/investment/events/${id}`)
}

/** 手动触发 AI 评估 */
export function runInvestmentEventAiEval(id: number) {
  return post<InvestmentEvent>(`/investment/events/${id}/ai-eval`, {})
}

export interface BatchCreateInvestmentEventsResult {
  successCount: number
  failCount: number
  errors: Array<{ index: number; title?: string; message: string }>
  items: InvestmentEvent[]
}

/** 批量导入关注事件 */
export function batchCreateInvestmentEvents(items: CreateInvestmentEventDto[]) {
  return post<BatchCreateInvestmentEventsResult>('/investment/events/batch', { items })
}
