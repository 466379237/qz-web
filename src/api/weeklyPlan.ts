import { get, post, put as putReq, del, patch } from './request'
import type {
  WeeklyPlan,
  WeeklyPlanDto,
  ReviewPlanDto,
  PaginatedData,
  DeletePlanBatchDto,
  DeletePlanBatchResult,
  CalendarOverviewData,
} from '@/types'

/** 查询计划列表（支持按月筛选） */
export function getWeeklyPlans(params?: Record<string, any>) {
  return get<PaginatedData<WeeklyPlan>>('/weeklyPlans', params)
}

/** 创建计划（单日） */
export function createWeeklyPlan(data: WeeklyPlanDto) {
  return post<WeeklyPlan>('/weeklyPlans', data)
}

/**
 * 批量创建多天计划（按日期范围展开，跳过周末）
 * 单日计划（planEndDate 为空或与 planDate 相同）会回退到单条创建逻辑
 */
export function createBatchPlans(data: WeeklyPlanDto) {
  return post<WeeklyPlan[]>('/weeklyPlans/batch', data)
}

/** 编辑计划（单条） */
export function updateWeeklyPlan(id: number, data: Partial<WeeklyPlanDto>) {
  return putReq<WeeklyPlan>(`/weeklyPlans/${id}`, data)
}

/**
 * 同步更新组计划（按新日期范围重新展开，软删除多余 + 更新共享 + 新建缺失）
 */
export function updateBatchPlans(groupId: string, data: Partial<WeeklyPlanDto>) {
  return putReq<WeeklyPlan[]>(`/weeklyPlans/group/${groupId}`, data)
}

/** 查询组计划详情（用于编辑回显） */
export function getPlansByGroup(groupId: string) {
  return get<WeeklyPlan[]>(`/weeklyPlans/group/${groupId}`)
}

/** 删除计划（单条） */
export function deleteWeeklyPlan(id: number) {
  return del<{ id: number; deletedAt: string }>(`/weeklyPlans/${id}`)
}

/**
 * 批量删除计划（按 groupId 或 ids）
 * 注意：axios delete 通过 config.data 传 body
 */
export function deleteBatchPlans(payload: DeletePlanBatchDto) {
  return del<DeletePlanBatchResult>('/weeklyPlans/batch', { data: payload })
}

/** 更新计划状态 */
export function updatePlanStatus(id: number, status: string, executedTradeId?: number) {
  return patch<WeeklyPlan>(`/weeklyPlans/${id}/status`, { status, executedTradeId })
}

/** 复盘计划 */
export function reviewWeeklyPlan(id: number, data: ReviewPlanDto) {
  return post<WeeklyPlan>(`/weeklyPlans/${id}/review`, data)
}

/** 生成指定月的交割日提醒计划 */
export function generateReminderPlans(year: number, month: number) {
  return post<WeeklyPlan[]>('/weeklyPlans/generate-reminders', { year, month })
}

/** 日历总览：本月计划 + 本月交割日 + 交割日前2天控制仓位计划 */
export function getCalendarOverview(params: { year: number; month: number; status?: string }) {
  return get<CalendarOverviewData>('/weeklyPlans/calendar-overview', params)
}
