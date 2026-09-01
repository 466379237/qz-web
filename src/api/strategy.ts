/**
 * 战法管理 API
 * 对应后端 /api/v1/strategies 路由（CRUD + 启停 + 绩效统计 + 轮次归因）
 */
import { get, post, put, del, patch } from './request'
import type { StrategyItem, StrategyPerformanceItem, StrategyDto } from '@/types/strategy'

/** 查询战法列表（enabled 不传=全部） */
export function getStrategies(params?: { enabled?: boolean }) {
  return get<StrategyItem[]>('/strategies', params)
}

/** 新增战法 */
export function createStrategy(data: StrategyDto) {
  return post<StrategyItem>('/strategies', data)
}

/** 编辑战法（内置战法 strategyKey 不可改） */
export function updateStrategy(id: number, data: StrategyDto) {
  return put<StrategyItem>(`/strategies/${id}`, data)
}

/** 删除战法（软删；内置战法不可删） */
export function deleteStrategy(id: number) {
  return del<{ id: number; deletedAt: string }>(`/strategies/${id}`)
}

/** 启用/停用战法（38战法停用 = AI 维度整体下线） */
export function toggleStrategyStatus(id: number, enabled: boolean) {
  return patch<StrategyItem>(`/strategies/${id}/status`, { enabled })
}

/** 查询战法绩效统计（strategyId 不传=全部战法） */
export function getStrategyPerformance(params?: { strategyId?: number }) {
  return get<StrategyPerformanceItem[]>('/strategies/performance', params)
}

/** 轮次归因：设置/清空轮次关联战法 */
export function assignRoundStrategy(roundId: number, strategyId: number | null) {
  return put<{ id: number; strategyId: number | null }>(`/strategies/rounds/${roundId}/strategy`, { strategyId })
}
