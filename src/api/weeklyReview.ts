import { get, post, del } from './request'

/** 周复盘单股周内逐日明细 */
export interface WeeklyStockDay {
  date: string
  latestPrice: number | null
  unrealizedPnl: number | null
  pnlRatio: number | null
  trendType: string | null
}

/** 周复盘持仓周数据（后端由 holding_snapshots 按周聚合） */
export interface WeeklyStockData {
  stockCode: string
  stockName: string
  /** 周初价（周内首条快照） */
  weekStartPrice: number | null
  /** 周末价（周内末条快照） */
  weekEndPrice: number | null
  /** 成本价（周内末条快照，与周末价同一时点口径） */
  costPrice: number | null
  /** 周涨跌幅% */
  weekChangePct: number | null
  /** 周末浮盈 */
  weekPnl: number | null
  /** 周末盈亏率% */
  weekPnlRatio: number | null
  /** 周末持仓数量 */
  quantity: number
  trendType: string | null
  trendDays: number | null
  /** 数据实际所属快照日期（仅当前周兜底时有值） */
  dataDate?: string | null
  days: WeeklyStockDay[]
}

/** 周持仓数据响应 */
export interface WeekDataResult {
  weekStartDate: string
  weekEndDate: string
  /** 所选周是否包含今天 */
  isCurrentWeek?: boolean
  /** 当前周无快照时是否使用上一交易日快照兜底 */
  fallback?: boolean
  /** 兜底数据实际快照日期 YYYY-MM-DD */
  dataDate?: string | null
  stocks: WeeklyStockData[]
}

/** 个股决策枚举 */
export type WeeklyDecision = 'HOLD' | 'REDUCE' | 'SELL'

/**
 * 周复盘表格行：周数据 + 决策编辑态
 * 周复盘页与股票详情弹窗共享（弹窗按索引读写同一份行数据）
 */
export interface WeeklyStockRow {
  stockCode: string
  stockName: string
  weekStartPrice: number | null
  weekEndPrice: number | null
  costPrice: number | null
  weekChangePct: number | null
  weekPnl: number | null
  weekPnlRatio: number | null
  quantity: number | null
  trendType: string | null
  trendDays: number | null
  /** 数据实际所属快照日期（仅当前周兜底时有值） */
  dataDate: string | null
  /** 决策（空串 = 未决策） */
  decision: string
  /** 决策理由 */
  reason: string
}

/** 周复盘个股决策（保存入参 & 回显） */
export interface WeeklyReviewStock {
  stockCode: string
  stockName: string
  decision: WeeklyDecision
  reason?: string
  weekStartPrice?: number | null
  weekEndPrice?: number | null
  weekChangePct?: number | null
  weekPnl?: number | null
}

/** 周复盘保存入参 */
export interface SaveWeeklyReviewDto {
  weekStartDate: string
  weekEndDate: string
  investmentDirection?: string
  notes?: string
  stocks: WeeklyReviewStock[]
}

/** 周复盘记录（按周回显） */
export interface WeeklyReviewRecord {
  id: number
  uuid: string
  weekStartDate: string
  weekEndDate: string
  investmentDirection: string
  notes: string
  updatedAt: string
  stocks: WeeklyReviewStock[]
}

/** 周复盘历史列表项（瘦投影） */
export interface WeeklyReviewListItem {
  id: number
  uuid: string
  weekStartDate: string
  weekEndDate: string
  directionBrief: string
  stockCount: number
  updatedAt: string
}

/** 查询指定周的持仓盈亏走势数据 */
export function getWeeklyWeekData(startDate: string, endDate: string) {
  return get<WeekDataResult>('/weekly-reviews/week-data', { startDate, endDate })
}

/** 保存周复盘（按周 upsert，个股决策替换式写入） */
export function saveWeeklyReview(data: SaveWeeklyReviewDto) {
  return post<WeeklyReviewRecord>('/weekly-reviews', data)
}

/** 按周回显已保存的周复盘（无记录返回 null） */
export function getWeeklyReviewByWeek(weekStart: string) {
  return get<{ review: WeeklyReviewRecord | null }>('/weekly-reviews', { weekStart })
}

/** 历史周复盘列表 */
export function getWeeklyReviewList(page = 1, pageSize = 10) {
  return get<{ list: WeeklyReviewListItem[]; total: number; page: number; pageSize: number }>(
    '/weekly-reviews/list',
    { page, pageSize },
  )
}

/** 删除周复盘 */
export function deleteWeeklyReview(id: number) {
  return del<{ id: number }>(`/weekly-reviews/${id}`)
}