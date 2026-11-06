import { get, post, put, patch, del } from './request'
import type {
  AiModeRecord,
  AiModeRunRecord,
  AiModeRunStartResult,
  AiModeUsageStats,
  SaveAiModeDto,
  RunAiModeDto,
} from '@/types'

/** 查询 智能体列表（支持按名称关键词过滤，全量返回） */
export function getAiModes(params?: { keyword?: string }) {
  return get<AiModeRecord[]>('/ai-modes', params)
}

/** 分页查询 智能体列表（带 page 时服务端分页返回 {list,total,page,pageSize}） */
export function getAiModesPage(params?: { page?: number; pageSize?: number; keyword?: string }) {
  return get<{ list: AiModeRecord[]; total: number; page: number; pageSize: number }>('/ai-modes', params)
}

/** 创建 智能体 */
export function createAiMode(data: SaveAiModeDto) {
  return post<AiModeRecord>('/ai-modes', data)
}

/** 更新 智能体 */
export function updateAiMode(id: number, data: SaveAiModeDto) {
  return put<AiModeRecord>(`/ai-modes/${id}`, data)
}

/** 切换 智能体启用状态 */
export function toggleAiMode(id: number) {
  return patch<{ enabled: boolean }>(`/ai-modes/${id}/toggle`, {})
}

/** 删除 智能体（软删除，历史运行记录保留） */
export function deleteAiMode(id: number) {
  return del(`/ai-modes/${id}`)
}

/** 启动调试运行（异步）：立刻返回 runId，LLM 调用后台执行，前端轮询结果 */
export function runAiMode(id: number, data: RunAiModeDto) {
  return post<AiModeRunStartResult>(`/ai-modes/${id}/run`, data, { timeout: 15000 })
}

/** 查询单条运行记录（异步轮询用） */
export function getAiModeRun(runId: number) {
  return get<AiModeRunRecord>(`/ai-modes/runs/${runId}`)
}

/** 取消运行中的调试任务 */
export function cancelAiModeRun(runId: number) {
  return post(`/ai-modes/runs/${runId}/cancel`, {})
}

/** 查询某模式的历史运行记录（分页） */
export function getAiModeRuns(modeId: number, params?: { page?: number; pageSize?: number }) {
  return get<{ list: AiModeRunRecord[]; total: number; page: number; pageSize: number }>(
    `/ai-modes/${modeId}/runs`,
    params
  )
}

/** 查询某模式的用量/成本统计（按模型分组） */
export function getAiModeUsageStats(modeId: number, params?: { days?: number }) {
  return get<AiModeUsageStats>(`/ai-modes/${modeId}/usage-stats`, params)
}
