import { get, post, patch, del } from './request'
import type { HoldingItem, DashboardSummary, UploadSnapshotResult, HoldingSnapshot, AssessmentData, SaveAssessmentDto, SnapshotBatch } from '@/types'

/** 查询当前持仓列表 */
export function getHoldings() {
  return get<HoldingItem[]>('/holdings')
}

/** 查询单只股票持仓 */
export function getHoldingByCode(stockCode: string) {
  return get<HoldingItem>(`/holdings/${stockCode}`)
}

/** 仪表盘聚合数据 */
export function getDashboardSummary() {
  return get<DashboardSummary>('/dashboard/summary')
}

/** 同步所有持仓股票实时价格 */
export function syncStockPrices() {
  return post<{ message: string; results: any[] }>('/holdings/sync-price', {})
}

/** 查询股票持仓详情（含交易记录、轮次信息、最高盈利、跌落） */
export function getHoldingDetail(stockCode: string) {
  return get<any>(`/holdings/${stockCode}/detail`)
}

/** 上传快照数据（文本方式） */
export function uploadSnapshot(content: string, snapshotDate?: string) {
  return post<UploadSnapshotResult>('/holdings/upload-snapshot', { content, snapshotDate })
}

/** 获取单只股票历史快照 */
export function getSnapshotHistory(stockCode: string) {
  return get<{ stockCode: string; stockName: string; records: HoldingSnapshot[] }>(
    `/holdings/snapshot-history/${stockCode}`
  )
}

/** 更新持股状态 */
export function updateHoldingStatus(stockCode: string, holdingStatus: string) {
  return patch(`/holdings/holding-status/${stockCode}`, { holdingStatus })
}

/** 保存当天评估（AI + 个人） */
export function saveAssessment(data: SaveAssessmentDto) {
  return post<AssessmentData>('/holdings/save-assessment', data)
}

/** 获取某只股票的最新评估数据 */
export function getAssessment(stockCode: string) {
  return get<AssessmentData>(`/holdings/assessments/${stockCode}`)
}

/** 批量 AI 评估 */
export function batchAiAssessment(content: string, snapshotDate?: string) {
  return post<{ count: number }>('/holdings/batch-ai-assessment', { content, snapshotDate })
}

/** 获取上传批次列表 */
export function getSnapshotBatches(params?: Record<string, string>) {
  return get<SnapshotBatch[]>('/holdings/snapshot-batches', params)
}

/** 获取某批次详情 */
export function getSnapshotBatchDetail(batchId: string) {
  return get<{ batchId: string; records: any[] }>(`/holdings/snapshot-batches/${batchId}`)
}

/** 删除某批次所有记录 */
export function deleteSnapshotBatch(batchId: string) {
  return del<{ batchId: string; deletedCount: number }>(`/holdings/snapshot-batches/${batchId}`)
}
