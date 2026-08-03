import { get, post, put, patch, del } from './request'
import type { AiSkillRecord, AiSkillVersionRecord, SaveAiSkillDto } from '@/types'

/** 查询 AI 技能列表（支持分类/关键词筛选） */
export function getAiSkills(params?: { category?: string; keyword?: string }) {
  return get<AiSkillRecord[]>('/ai-skills', params)
}

/** 创建 AI 技能 */
export function createAiSkill(data: SaveAiSkillDto) {
  return post<AiSkillRecord>('/ai-skills', data)
}

/** 更新 AI 技能（version+1，保留旧版本） */
export function updateAiSkill(id: number, data: SaveAiSkillDto) {
  return put<AiSkillRecord>(`/ai-skills/${id}`, data)
}

/** 切换 AI 技能启用状态（不产生版本） */
export function toggleAiSkill(id: number) {
  return patch(`/ai-skills/${id}/toggle`, {})
}

/** 删除 AI 技能（软删除，保留版本记录） */
export function deleteAiSkill(id: number) {
  return del(`/ai-skills/${id}`)
}

/** 查询 AI 技能历史版本列表 */
export function getAiSkillVersions(skillId: number) {
  return get<AiSkillVersionRecord[]>(`/ai-skills/${skillId}/versions`)
}

/** 回滚 AI 技能到指定版本（生成新版本） */
export function rollbackAiSkill(skillId: number, version: number) {
  return post<AiSkillRecord>(`/ai-skills/${skillId}/rollback`, { version })
}
