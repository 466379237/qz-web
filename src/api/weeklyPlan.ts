import { get, post, put as putReq, del, patch } from './request'
import type { WeeklyPlan, WeeklyPlanDto, ReviewPlanDto, PaginatedData } from '@/types'

/** 查询计划列表（支持按月筛选） */
export function getWeeklyPlans(params?: Record<string, any>) {
  return get<PaginatedData<WeeklyPlan>>('/weeklyPlans', params)
}

/** 创建计划 */
export function createWeeklyPlan(data: WeeklyPlanDto) {
  return post<WeeklyPlan>('/weeklyPlans', data)
}

/** 编辑计划 */
export function updateWeeklyPlan(id: number, data: Partial<WeeklyPlanDto>) {
  return putReq<WeeklyPlan>(`/weeklyPlans/${id}`, data)
}

/** 删除计划 */
export function deleteWeeklyPlan(id: number) {
  return del<{ id: number; deletedAt: string }>(`/weeklyPlans/${id}`)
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
