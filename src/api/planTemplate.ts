import { get, post, put as putReq, del } from './request'
import type { PlanTemplate } from '@/types'

/** 获取所有启用的模板 */
export function getPlanTemplates() {
  return get<PlanTemplate[]>('/planTemplates')
}

/** 创建模板 */
export function createPlanTemplate(data: Partial<PlanTemplate>) {
  return post<PlanTemplate>('/planTemplates', data)
}

/** 更新模板 */
export function updatePlanTemplate(id: number, data: Partial<PlanTemplate>) {
  return putReq<PlanTemplate>(`/planTemplates/${id}`, data)
}

/** 删除模板 */
export function deletePlanTemplate(id: number) {
  return del(`/planTemplates/${id}`)
}