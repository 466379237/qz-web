/**
 * 股池管理 API
 */
import { get, post, put, del } from './request'
import type { StockPoolItem, StockPoolDto, PaginatedData, StockRoundRecord, SaveStockRoundRecordDto, TradingRound, RoundDetail, StockLookupResult, ActiveEtfType } from '@/types'

// ========== 股票代码/名称互查 ==========

/** 股池 ETF 主动/被动分类（只读，用于 ETF 页「ETF类型」列） */
export function getEtfTypes() {
  return get<Array<{ stockCode: string; etfType: ActiveEtfType }>>('/stockPool/etf-types', {}, { timeout: 60000 })
}

/** 股票代码/名称互查（输入其一，返回候选列表，用于自动补全另一项） */
export function lookupStock(keyword: string) {
  return get<StockLookupResult>('/stocks/lookup', { keyword })
}

/** 股票权威解析（妙想优先，新浪兜底）：新增股票点确定后回填正确代码/名称（妙想链路较慢，超时放宽到 60s） */
export function resolveStock(keyword: string) {
  return get<StockLookupResult>('/stocks/resolve', { keyword }, { timeout: 60000 })
}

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

/** 批量补齐板块：对板块为空的股票从东财拉取所属板块（逐股串行拉取，耗时较长） */
export function backfillSectors() {
  return post<{ checked: number; filled: number; failed: number }>('/stockPool/backfill-sectors', {}, { timeout: 120000 })
}

/**
 * 手动调整最高盈利，并重新计算警戒价格、撤离价格、当前跌落、模式、持股状态等衍生指标
 * 适用于：错过警戒线未及时卖出、上午卖完下午又买入进入新一轮持仓等场景
 */
export function adjustHighestProfit(stockCode: string, newHighestProfit: number) {
  return post<StockPoolItem>(`/stockPool/${stockCode}/adjust-highest-profit`, { newHighestProfit })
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
