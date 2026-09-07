/**
 * 本月投资板块 API
 * 用户按月从概念板块库中多选投资方向（1~5 个）
 */
import { get, put } from './request'
import type { ApiResponse, MonthlySectorSelectionItem, SaveMonthlySectorSelectionDto, SectorHeatItem } from '@/types'

/** 查询某年月的已选投资板块 */
export function getMonthlySectorSelections(params: { year: number; month: number }) {
  return get<MonthlySectorSelectionItem[]>('/monthly-sectors', params)
}

/** 保存某年月的投资板块（替换式，conceptIds 为该月完整选择） */
export function saveMonthlySectorSelections(data: SaveMonthlySectorSelectionDto) {
  return put<MonthlySectorSelectionItem[]>('/monthly-sectors', data)
}

/** 概念板块热度列表（有效期窗口内积分，可为负）；lastScoredAt=最近一次打分时间 */
export function getMonthlySectorHeat() {
  return get<SectorHeatItem[]>('/monthly-sectors/heat') as Promise<
    ApiResponse<SectorHeatItem[]> & { lastScoredAt?: string | null }
  >
}
