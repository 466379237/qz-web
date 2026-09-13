import { get, post, put as putReq, del, patch } from './request'
import type { ScheduledPlan, ScheduledPlanDto, ScheduledAiRun } from '@/types'

/** 定时计划列表响应 */
export interface ScheduledPlanListResult {
  list: ScheduledPlan[]
  total: number
}

/** 查询定时计划列表 */
export function getScheduledPlans(params?: { enabled?: boolean; recurType?: string; taskType?: string; name?: string }) {
  return get<ScheduledPlanListResult>('/scheduledPlans', params)
}

/** 新建定时计划 */
export function createScheduledPlan(data: ScheduledPlanDto) {
  return post<ScheduledPlan>('/scheduledPlans', data)
}

/** 更新定时计划 */
export function updateScheduledPlan(id: number, data: Partial<ScheduledPlanDto>) {
  return putReq<ScheduledPlan>(`/scheduledPlans/${id}`, data)
}

/** 启停定时计划 */
export function setScheduledPlanEnabled(id: number, enabled: boolean) {
  return patch<ScheduledPlan>(`/scheduledPlans/${id}/enabled`, { enabled })
}

/** 删除定时计划 */
export function deleteScheduledPlan(id: number) {
  return del<{ id: number; deleted: boolean }>(`/scheduledPlans/${id}`)
}

/** 批量删除同配置规则（name + recurType + recurValue 精确匹配） */
export function deleteScheduledPlansByConfig(data: { name: string; recurType: string; recurValue?: string }) {
  return del<{ deleted: number; ids: number[] }>('/scheduledPlans/by-config', { data })
}

/** 手动立刻执行一次（force=true 对 AI_ANALYSIS 规则做强制重跑，覆盖当日已有结果） */
export function runScheduledPlan(id: number, force = false) {
  return post<any>(`/scheduledPlans/${id}/run`, { force })
}

/** 查询 AI 盯盘分析结果（date 缺省今天） */
export function getScheduledAiRuns(date?: string) {
  return get<ScheduledAiRun[]>('/scheduledPlans/ai-runs', { date })
}
