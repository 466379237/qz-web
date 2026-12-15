import { get, post, put as putReq, del } from './request'
import type { ReviewRecord, CreateReviewDto, UpdateReviewDto, UpdateHoldingNoteDto, SavePersonalReviewsDto, PaginatedData, ChannelHoldingCheck, StopLossWatchAnalysis, ActiveEtfCheck, ActiveEtfCheckStatus } from '@/types'
import type { AxiosRequestConfig } from 'axios'

/**
 * 构建复盘API路径和参数
 * 若 id 为 uuid（字符串且包含'-'），则 path 传 0 并附加 ?uuid=xxx
 */
function buildReviewUrl(id: number | string, suffix = ''): { url: string; params?: Record<string, any> } {
  const isUuid = typeof id === 'string'
  return {
    url: `/reviews/${isUuid ? '0' : id}${suffix}`,
    params: isUuid ? { uuid: id } : undefined,
  }
}

/** 查询复盘列表 */
export function getReviewList(params?: Record<string, any>) {
  return get<PaginatedData<ReviewRecord>>('/reviews', params)
}

/** 获取复盘详情（支持 uuid 或数字 id） */
export function getReviewDetail(id: number | string) {
  const { url, params } = buildReviewUrl(id)
  return get<ReviewRecord>(url, params)
}

/** 获取某只股票的上一条复盘记录 */
export function getPreviousHoldingReview(stockCode: string, excludeReviewId: number | string) {
  return get('/reviews/previous-holding-review', { stockCode, excludeReviewId })
}

/** 获取某股票 38战法 MA3/MA8 相差值历史（升序，供曲线图） */
export function getMaDiffHistory(stockCode: string, limit = 60) {
  return get<Array<{ tradeDate: string; ma3: number | null; ma8: number | null; diffPct: number | null }>>(
    '/reviews/ma-diff-history',
    { code: stockCode, limit },
  )
}

/** 获取本次复盘的「止损破位关注股 38 战法跟踪」分析结果 */
export function getStopLossWatchAnalysis(id: number | string) {
  const { url, params } = buildReviewUrl(id, '/stop-loss-watch')
  return get<StopLossWatchAnalysis>(url, params)
}

/** 查询某只股票的历史复盘记录列表（排除当前复盘，按时间倒序），供「上一条记录」时间下拉切换使用 */
export function getPreviousHoldingReviewList(stockCode: string, excludeReviewId: number | string) {
  return get('/reviews/previous-holding-review-list', { stockCode, excludeReviewId })
}

/** 创建复盘（后端异步 AI：接口立即返回，进度通过 aiReviewResult.progress 轮询获取） */
export function createReview(data: CreateReviewDto) {
  return post<ReviewRecord>('/reviews', data)
}

/** 更新复盘（支持 uuid 或数字 id） */
export function updateReview(id: number | string, data: UpdateReviewDto) {
  const { url, params } = buildReviewUrl(id)
  return putReq<ReviewRecord>(url, data, params ? { params } as AxiosRequestConfig : undefined)
}

/** 删除复盘（支持 uuid 或数字 id） */
export function deleteReview(id: number | string) {
  const { url, params } = buildReviewUrl(id)
  return del<{ id: number; deletedAt: string }>(url, params ? { params } as AxiosRequestConfig : undefined)
}

/** 完成个人复盘，保存所有笔记（支持 uuid 或数字 id） */
export function completePersonalReview(id: number | string, data: SavePersonalReviewsDto) {
  const { url, params } = buildReviewUrl(id, '/personal-complete')
  return post<ReviewRecord>(url, data, params ? { params } as AxiosRequestConfig : undefined)
}

/** 触发 AI 复盘续跑 / 重新生成（支持 uuid 或数字 id；同步等待最长 15 分钟） */
export function completeReview(id: number | string) {
  const { url, params } = buildReviewUrl(id, '/complete')
  // 手动“重新生成”视为强制重跑：绕过当天 15:00 后已检查的跳过逻辑
  const config: AxiosRequestConfig = { timeout: 900000, params: { ...(params || {}), force: 1 } }
  return post<ReviewRecord>(url, {}, config)
}

/**
 * 保存单股 AI 分析结果到复盘记录（aiReviewResult.stocks 按 code upsert）
 * 统一 AI 分析走测评接口 ai-query（只读），此接口负责把结果写回复盘供详情页等展示
 */
export function saveHoldingAiResult(id: number | string, holdingId: number, stock: Record<string, any>) {
  const { url, params } = buildReviewUrl(id, `/holdings/${holdingId}/save-ai-result`)
  const config: AxiosRequestConfig = { timeout: 60000 }
  if (params) config.params = params
  return post<ReviewRecord>(url, { stock }, config)
}

/** 更新持股明细笔记 */
export function updateHoldingNote(holdingId: number, data: UpdateHoldingNoteDto) {
  return putReq<ReviewRecord>(`/reviews/holdings/${holdingId}/note`, data)
}

/** 保存单只持股的个人复盘信息（笔记 + 标记为草稿 + 固化风控指标） */
export function saveHoldingReview(
  holdingId: number,
  data: {
    personalNote: string
    /** 使用档位（从 stock_pool 实时数据固化） */
    gridTier?: string
    /** 警戒价格（从 stock_pool 实时数据固化） */
    warningPrice?: number
    /** 撤离价格（从 stock_pool 实时数据固化） */
    withdrawalPrice?: number
    /** DK状态（从 stock_pool 实时数据固化，作为每日历史记录） */
    dkStatus?: string
    /** BOLL指标（从 stock_pool 实时数据固化，作为每日历史记录） */
    bollStatus?: string
    /** SKDJ指标（从 stock_pool 实时数据固化，作为每日历史记录） */
    skdjStatus?: string
    /** MACD指标（从 stock_pool 实时数据固化，作为每日历史记录） */
    macdStatus?: string
    /** 暂存模式：落库但不将复盘状态标记为 DRAFT（个人复盘「暂存」按钮使用） */
    staged?: boolean
  }
) {
  return post(`/reviews/holdings/${holdingId}/save-personal-review`, data)
}

/** 批量完成所有持股复盘（DRAFT → COMPLETED，支持 uuid 或数字 id） */
export function batchCompleteHoldings(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/batch-complete-holdings')
  return putReq(url, {}, params ? { params } as AxiosRequestConfig : undefined)
}

/** 获取主动ETF分析结果（个人复盘第5环节，支持 uuid 或数字 id） */
export function getActiveEtfCheck(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/active-etf-check')
  return get<ActiveEtfCheck | null>(url, params)
}

/** 触发主动ETF采集（异步执行，立即返回 RUNNING） */
export function runActiveEtfCheck(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/active-etf-check/run')
  return post<{ status: ActiveEtfCheckStatus; alreadyRunning: boolean }>(
    url,
    {},
    params ? { params } as AxiosRequestConfig : undefined,
  )
}

/** 获取关注股购入检查（无则生成候选骨架） */
export function getWatchlistPurchaseCheck(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/watchlist-purchase-check')
  return get(url, params)
}

/** 启动关注股 AI 购入建议（异步启动器，立即返回 AI_RUNNING；进度通过 getWatchlistPurchaseCheck 轮询） */
export function runWatchlistPurchaseCheckAi(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/watchlist-purchase-check/run-ai')
  // 手动“重新分析”视为强制重跑：绕过当天 15:00 后已检查的跳过逻辑
  const config: AxiosRequestConfig = { timeout: 900000, params: { ...(params || {}), force: 1 } }
  return post(url, {}, config)
}

/** 保存关注股购入检查人工决策 */
export function saveWatchlistPurchaseCheck(
  reviewId: number | string,
  data: {
    items: Array<{
      watchlistId: number
      stockCode?: string
      manualDecision?: string
      manualNote?: string
    }>
    confirm?: boolean
  },
) {
  const { url, params } = buildReviewUrl(reviewId, '/watchlist-purchase-check')
  return putReq(url, data, params ? { params } as AxiosRequestConfig : undefined)
}

/** 获取渠道商持仓检查（自动生成候选骨架；refresh=true 时重建候选并合并保留已有 AI/人工结果） */
export function getChannelHoldingCheck(reviewId: number | string, refresh = false) {
  const { url, params } = buildReviewUrl(reviewId, '/channel-holding-check')
  return get<ChannelHoldingCheck>(url, { ...params, ...(refresh ? { refresh: 1 } : {}) })
}

/** 启动渠道商股票 AI 持仓建议（异步启动器，立即返回 AI_RUNNING；进度通过 getChannelHoldingCheck 轮询） */
export function runChannelHoldingCheckAi(reviewId: number | string) {
  const { url, params } = buildReviewUrl(reviewId, '/channel-holding-check/run-ai')
  // 手动“重新分析”视为强制重跑：绕过当天 15:00 后已检查的跳过逻辑
  const config: AxiosRequestConfig = { timeout: 900000, params: { ...(params || {}), force: 1 } }
  return post<ChannelHoldingCheck>(url, {}, config)
}
/** 持仓做T对账单项检查结果 */
export interface ReconcileCheckItem {
  code: string
  label: string
  status: 'PASS' | 'WARN' | 'FAIL' | 'SKIP'
  level: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH'
  detail: string
}

/** 持仓做T对账结果（进入个股页自动触发） */
export interface ReconcileCheckResult {
  disabled?: boolean
  error?: string
  recordId?: number | null
  runId?: number | null
  balanced?: boolean
  skipped?: boolean
  skipReason?: string
  residualQty?: number
  expectedQty?: number
  riskLevel?: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH'
  suggestion?: string
  anomalies?: Array<{ code: string; label: string; status: string; detail: string }>
  checks?: ReconcileCheckItem[]
  stockCode?: string
  stockName?: string
  tradeDate?: string
}

/** 触发持仓做T对账（纯规则工作流，页面异步调用，不阻塞交互） */
export function runReconcileCheck(
  data: { stockCode: string; tradeDate: string },
  config?: AxiosRequestConfig,
) {
  return post<ReconcileCheckResult>('/reviews/personal/reconcile-check', data, config)
}

/** 最近一次对账记录（页面标签/排查） */
export function getReconcileCheck(params: { stockCode: string; tradeDate: string }) {
  return get<ReconcileCheckResult | null>('/reviews/personal/reconcile-check', params)
}
/** 三号战法 v9 信号（趋势 'UP' 上涨 / 'DOWN' 下跌 / 'NEUTRAL' 缓冲区） */
export type StrategyV9Trend = 'UP' | 'DOWN' | 'NEUTRAL'

/** 当日信号：want 为信号性质（ALL 全卖 / ENTRY 重建底仓 / GRID 网格一买一卖） */
export interface StrategyV9Signal {
  action: 'BUY' | 'SELL' | 'HOLD'
  reason: string
  /** 挂单价 / 成交价；v11 起撤离、止损恒为 null（按当日收盘价成交） */
  triggerPrice: number | null
  /** 触发线（展示用，不是报价）：撤离线或 MA20，通常高于当日收盘价 */
  triggerLine?: number | null
  /** limit = 按 triggerPrice 挂单成交；close = 按当日收盘价成交 */
  fillMode?: 'limit' | 'close'
  want: 'ALL' | 'ENTRY' | 'GRID' | null
  qty: number
  oldBase: number | null
  newBase: number | null
}

/** 可继续推进的策略状态（每日落库，第二天接着算） */
export interface StrategyV9State {
  basePrice: number | null
  sellUnit: number
  effCost: number
  carryDays: number
  timeCostTotal: number
  prevPos: number | null
  prevAvgCost: number
  peakProfit: number
  dormant: boolean
  lockedQty: number
  gridSellQty: number
  trend: StrategyV9Trend
  prevClose: number | null
  prevDate: string | null
  since: string | null
  pending: {
    action: 'BUY' | 'SELL'
    triggerPrice: number
    qty: number
    oldBase: number
    newBase: number
    date: string
  } | null
}

/** 三号战法 v9 一次运行的结果（error 存在时其余字段可能缺省） */
export interface StrategyV9RunResult {
  error?: string
  recordId?: number | null
  strategy: string
  version: number
  stockCode: string
  stockName?: string
  /** 信号日 = 所用 K 线最后一根的日期 */
  tradeDate?: string
  klineBars?: number
  klineSource?: string | null
  position?: number
  avgCost?: number | null
  close?: number
  signal?: StrategyV9Signal
  state?: StrategyV9State
  meta?: Record<string, any>
  plan?: {
    nextBuy?: { triggerPrice: number; qty: number; amount: number | null; distancePct: number | null; paused: boolean }
    nextSell?: { triggerPrice: number; qty: number; amount: number | null; distancePct: number | null; lockedQty: number }
    guard?: { armed: boolean; triggerPrice: number | null }
    stop?: { mode: string; maLen: number | null; maPrice: number | null; below: boolean }
    entry?: { trendUp: boolean; aboveMa8: boolean; ma3Up: boolean } | null
  }
  params?: Record<string, any>
  initialized?: boolean
  adjusted?: boolean
  catchUpDays?: number
  pendingFilled?: boolean
}

/** 参数覆盖项：只接受后端引擎认识的键，非法键会被忽略 */
export interface StrategyV9ParamsInput {
  initialStockValue?: number
  armProfitMin?: number
  armProfitPct?: number
  lockBaseRatio?: number
}

/** 推进一次三号战法 v9 信号并落库（同一信号日重复调用幂等） */
export function runStrategyV9(
  data: { stockCode: string; stockName?: string; params?: StrategyV9ParamsInput; reset?: boolean },
  config?: AxiosRequestConfig,
) {
  return post<StrategyV9RunResult>('/reviews/personal/strategy-v9/run', data, config)
}

/** 最近一次落库的三号战法 v9 信号（只读查看，不重算） */
export function getStrategyV9Latest(params: { stockCode: string }) {
  return get<StrategyV9RunResult | null>('/reviews/personal/strategy-v9/latest', params)
}

/** 个人复盘：主力行为（洗盘/破位）判断结果 */
export interface TechPatternPanelResult {
  /** cache=当天 15:00 后复用；workflow=本次新跑 */
  source: 'cache' | 'workflow'
  stockCode: string
  updatedAt: string | null
  dataAsOf: string | null
  verdict: string
  verdictLabel: string
  isWashout: boolean
  isBreakdown: boolean
  fakeBreakdown: boolean
  structureKey: string
  structureLabel: string
  confidence: number
  /** 破位价：跌破该价视为有效破位 */
  breakLine: number | null
  supportPrice: number | null
  /** 最近压力线 */
  resistancePrice: number | null
  resistanceSource: string | null
  resistanceCandidates: Array<{ price: number; source: string }>
  washoutEndHitCount: number
  dataWarnings: string[]
}

/**
 * 主力行为（洗盘/破位）判定：后端按「当天 15:00 后已成功则复用」返回
 * @param data.force true=手动强制重算
 */
export function runTechPattern(data: { stockCode: string; force?: boolean }) {
  // 首次未命中缓存时会同步跑一次工作流（含 1 次 LLM，冷启动约 10s+），单独放宽超时避免全局 15s 截断
  return post<TechPatternPanelResult>('/reviews/personal/tech-pattern/run', data, { timeout: 60000 })
}
