import { get, post, put, patch, del } from './request'
import type { AiModeRecord, AiModeRunRecord, AiModeRunResult, SaveAiModeDto, RunAiModeDto } from '@/types'

/** 查询 AI 模式列表（支持按名称关键词过滤） */
export function getAiModes(params?: { keyword?: string }) {
  return get<AiModeRecord[]>('/ai-modes', params)
}

/** 创建 AI 模式 */
export function createAiMode(data: SaveAiModeDto) {
  return post<AiModeRecord>('/ai-modes', data)
}

/** 更新 AI 模式 */
export function updateAiMode(id: number, data: SaveAiModeDto) {
  return put<AiModeRecord>(`/ai-modes/${id}`, data)
}

/** 切换 AI 模式启用状态 */
export function toggleAiMode(id: number) {
  return patch(`/ai-modes/${id}/toggle`, {})
}

/** 删除 AI 模式（软删除，历史运行记录保留） */
export function deleteAiMode(id: number) {
  return del(`/ai-modes/${id}`)
}

/** 调试运行：LLM 调用 + 解析 + 落库
 * single 约 75s；multi_agent（4 并行 + 1 汇总）放宽到 180s
 */
export function runAiMode(id: number, data: RunAiModeDto, options?: { multiAgent?: boolean }) {
  const timeout = options?.multiAgent ? 180000 : 75000
  return post<AiModeRunResult>(`/ai-modes/${id}/run`, data, { timeout })
}

/** 查询某模式的历史运行记录（分页） */
export function getAiModeRuns(modeId: number, params?: { page?: number; pageSize?: number }) {
  return get<{ list: AiModeRunRecord[]; total: number; page: number; pageSize: number }>(
    `/ai-modes/${modeId}/runs`,
    params
  )
}
