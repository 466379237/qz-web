import { get } from './request'
import type {
  AiWorkflowAuditLogItem,
  AiWorkflowConfigItem,
  AiWorkflowDetail,
  AiWorkflowListItem,
  AiWorkflowRunDetail,
  AiWorkflowRunListItem,
  AiWorkflowStepDetail,
  AiToolDetail,
  AiToolListItem,
  PaginatedData,
} from '@/types'

/**
 * AI 工作流注册表只读接口（B7）
 *
 * 只导出 GET 封装：注册表页面不提供任何编辑/启停/删除/发布入口，
 * 前端也不拼接 url/method，工具侧只按 toolKey + params 读取注册信息。
 */

/** 工作流列表（后端瘦投影：不含 definition / config） */
export function getAiWorkflows() {
  return get<AiWorkflowListItem[]>('/ai-workflows/workflows')
}

/** 工作流灰度/执行参数（总开关、白名单、各链路开关；读接口登录可见） */
export function getAiWorkflowConfigs() {
  return get<AiWorkflowConfigItem[]>('/ai-workflows/configs')
}

/** 工作流详情：版本清单 + 指定版本（默认当前生效版本）的节点与边 */
export function getAiWorkflowDetail(idOrKey: string | number, versionId?: number) {
  return get<AiWorkflowDetail>(`/ai-workflows/workflows/${idOrKey}`, versionId ? { versionId } : undefined)
}

/** run 列表（后端瘦投影 + 索引列排序 + 分页） */
export function getAiWorkflowRuns(params: {
  page?: number
  pageSize?: number
  workflowId?: number
  status?: string
  bizKey?: string
}) {
  return get<PaginatedData<AiWorkflowRunListItem>>('/ai-workflows/runs', params)
}

/** run 详情：主表 + step trace 瘦投影（含逐次尝试 attemptNo） */
export function getAiWorkflowRunDetail(runId: number) {
  return get<AiWorkflowRunDetail>(`/ai-workflows/runs/${runId}`)
}

/** 单节点详情：唯一带 input/output JSON 的接口（后端 32KB 截断） */
export function getAiWorkflowStepDetail(stepId: number) {
  return get<AiWorkflowStepDetail>(`/ai-workflows/steps/${stepId}`)
}

/** 工具注册清单（含 read_only 标记，列表为瘦投影） */
export function getAiTools(params?: {
  page?: number
  pageSize?: number
  keyword?: string
  toolGroup?: string
  riskLevel?: string
  aiEnabled?: boolean
}) {
  return get<PaginatedData<AiToolListItem>>('/ai/tools', params as Record<string, any>)
}

/** 工具注册详情（含 input_schema） */
export function getAiToolDetail(toolKey: string) {
  return get<AiToolDetail>(`/ai/tools/${toolKey}`)
}

/**
 * 审计记录列表（只读，灰度期可观测入口）
 * 后端按 created_at, id 倒序；startTime / endTime 传 YYYY-MM-DD 时按自然日闭区间。
 */
export function getAiWorkflowAuditLogs(params: {
  page?: number
  pageSize?: number
  workflowKey?: string
  targetType?: string
  action?: string
  operatorId?: number
  startTime?: string
  endTime?: string
}) {
  return get<PaginatedData<AiWorkflowAuditLogItem>>('/ai-workflows/audit-logs', params)
}

/** 审计记录详情（只读元数据） */
export function getAiWorkflowAuditLogDetail(id: number) {
  return get<AiWorkflowAuditLogItem>(`/ai-workflows/audit-logs/${id}`)
}
