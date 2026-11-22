import { get, patch } from './request'
import type { DisciplineSummary, DisciplineViolation } from '@/types'

/** 违纪列表（P0：只提醒） */
export function getDisciplineList(params?: {
  tradeDate?: string
  status?: string
  stockCode?: string
  severity?: string
}) {
  return get<DisciplineViolation[]>('/discipline/list', params)
}

/** 违纪统计（只统计 WARN） */
export function getDisciplineSummary(days = 30) {
  return get<DisciplineSummary>('/discipline/summary', { days })
}

/**
 * 违纪状态流转
 * adoptBaseline=true 时同时把当前持仓设为新基数（吸收合法加仓，避免每天重复提醒）
 */
export function updateDisciplineStatus(
  id: number,
  data: { status: 'ACKNOWLEDGED' | 'DISMISSED' | 'WAIVED'; note?: string | null; adoptBaseline?: boolean },
) {
  return patch<DisciplineViolation>(`/discipline/${id}/status`, data)
}
