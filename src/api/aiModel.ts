import { get, post, put, patch, del } from './request'
import type { AiModelRecord, SaveAiModelDto } from '@/types'

/** 查询 AI 大模型列表 */
export function getAiModels() {
  return get<AiModelRecord[]>('/ai-models')
}

/** 创建 AI 大模型（首个模型自动设为默认） */
export function createAiModel(data: SaveAiModelDto) {
  return post<AiModelRecord>('/ai-models', data)
}

/** 更新 AI 大模型（apiKey 留空表示不修改原 Key） */
export function updateAiModel(id: number, data: SaveAiModelDto) {
  return put<AiModelRecord>(`/ai-models/${id}`, data)
}

/** 切换 AI 大模型启用状态（默认模型禁止停用） */
export function toggleAiModel(id: number) {
  return patch<{ enabled: boolean }>(`/ai-models/${id}/toggle`, {})
}

/** 设置默认模型（全局至多一个默认） */
export function setDefaultAiModel(id: number) {
  return patch(`/ai-models/${id}/default`, {})
}

/** 测试 AI 大模型连通性（真实调用该模型 API 验证配置） */
export function testAiModel(id: number) {
  return post<{ reply: string }>(`/ai-models/${id}/test`)
}

/** 删除 AI 大模型（默认模型禁止删除） */
export function deleteAiModel(id: number) {
  return del(`/ai-models/${id}`)
}
