import { get, post, patch, del } from './request'
import type { HoldingItem, DashboardSummary, UploadSnapshotResult, HoldingSnapshot, SnapshotBatch, SnapshotDateCheckResult, AssessmentConditionItem, SourceStatsItem } from '@/types'

/** 查询当前持仓列表 */
export function getHoldings() {
  return get<HoldingItem[]>('/holdings')
}

/** 按股票来源聚合统计「本轮 + 历史结束轮」盈亏 */
export function getSourceStats() {
  return get<SourceStatsItem[]>('/holdings/source-stats')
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

/** 上传快照数据（文本方式；overwrite=true 表示覆盖同日期已有快照；newListingCodes 为已确认的新股/新债代码） */
export function uploadSnapshot(
  content: string,
  snapshotDate?: string,
  title?: string,
  overwrite?: boolean,
  newListingCodes?: string[],
) {
  return post<UploadSnapshotResult>('/holdings/upload-snapshot', { content, snapshotDate, title, overwrite, newListingCodes })
}

/** 上传快照同日预检（一个日期只能有一个快照，返回该日期是否已有快照批次） */
export function checkSnapshotDate(snapshotDate: string) {
  return post<SnapshotDateCheckResult>('/holdings/upload-snapshot/check', { snapshotDate })
}

/** 获取单只股票历史快照（含当前轮开仓日期，供图表只显示本轮数据） */
export function getSnapshotHistory(stockCode: string) {
  return get<{ stockCode: string; stockName: string; roundStartDate: string | null; records: HoldingSnapshot[] }>(
    `/holdings/snapshot-history/${stockCode}`
  )
}

/** 更新持股状态 */
export function updateHoldingStatus(stockCode: string, holdingStatus: string) {
  return patch(`/holdings/holding-status/${stockCode}`, { holdingStatus })
}

/** 获取股票评估条件 */
export function getAssessmentConditions(stockCode: string) {
  return get<{ met: AssessmentConditionItem[]; unmatched: AssessmentConditionItem[] }>(
    `/holdings/assessment-conditions/${stockCode}`
  )
}

/** 批量导入AI评估（内容 + 日期） */
export function batchAiAssessment(content: string, snapshotDate?: string) {
  return post<{ count: number }>('/holdings/ai-assessment', { content, snapshotDate })
}

/** 保存股票评估条件（全量替换） */
export function saveAssessmentConditions(stockCode: string, conditions: AssessmentConditionItem[]) {
  return post<void>(`/holdings/assessment-conditions/${stockCode}`, { conditions })
}

/** 更新股票来源 */
export function updateStockSource(stockCode: string, stockSource: string) {
  return patch(`/holdings/stock-source/${stockCode}`, { stockSource })
}

/** 更新股票标签 */
export function updateStockTags(stockCode: string, stockTags: string) {
  return patch(`/holdings/stock-tags/${stockCode}`, { stockTags })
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
