/**
 * 股池管理 API
 */
import { get, post, put, del } from './request'
import type { StockPoolItem, StockPoolDto, PaginatedData, StockRoundRecord, SaveStockRoundRecordDto, TradingRound, RoundDetail } from '@/types'

/** 查询股池列表（分页） */
export function getStockPoolList(params?: Record<string, any>) {
  return get<PaginatedData<StockPoolItem>>('/stockPool', params)
}

/** 按股票代码查询单条股池记录 */
export function getStockPoolByCode(stockCode: string) {
  return get<StockPoolItem>(`/stockPool/${stockCode}`)
}

/** 创建股池记录 */
export function createStockPool(data: StockPoolDto) {
  return post<StockPoolItem>('/stockPool', data)
}

/** 更新股池记录 */
export function updateStockPool(id: number, data: Partial<StockPoolDto>) {
  return put<StockPoolItem>(`/stockPool/${id}`, data)
}

/** 删除股池记录 */
export function deleteStockPool(id: number) {
  return del<{ id: number }>(`/stockPool/${id}`)
}

// ========== 轮次记录 ==========

/** 获取该股票当前轮次的所有记录 */
export function getLatestRoundRecords(stockCode: string) {
  return get<StockRoundRecord[]>(`/stockPool/${stockCode}/roundRecords/latest`)
}

/** 获取该股票所有轮次记录 */
export function getRoundRecords(stockCode: string) {
  return get<StockRoundRecord[]>(`/stockPool/${stockCode}/roundRecords`)
}

/** 新增轮次记录 */
export function createRoundRecord(stockCode: string, data: SaveStockRoundRecordDto) {
  return post<StockRoundRecord>(`/stockPool/${stockCode}/roundRecords`, data)
}

/** 更新轮次记录 */
export function updateRoundRecord(id: number, data: Partial<SaveStockRoundRecordDto>) {
  return put<StockRoundRecord>(`/stockPool/roundRecords/${id}`, data)
}

/** 删除轮次记录 */
export function deleteRoundRecord(id: number) {
  return del<{ id: number }>(`/stockPool/roundRecords/${id}`)
}

// ========== 交易轮次历史（历史记录模块） ==========

/** 获取该股票的交易轮次历史列表 */
export function getRoundHistory(stockCode: string) {
  return get<TradingRound[]>(`/stockPool/${stockCode}/round-history`)
}

/** 获取轮次详情（关联交易 + 轮次期间的复盘数据） */
export function getRoundDetail(stockCode: string, roundId: number) {
  return get<RoundDetail>(`/stockPool/${stockCode}/rounds/${roundId}/detail`)
}
