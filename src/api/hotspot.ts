import { get, post } from './request'
import type { AiModeRunResult } from '@/types'
import type { HotspotPeriod, HotspotsChartBundle } from '@/views/investment/hotspotsChartData'
import type { HotspotsRecommendBundle } from '@/views/investment/hotspotsRecommendData'

/** 热点风向 AI 查询请求 */
export interface HotspotAiQueryDto {
  period?: HotspotPeriod
  question?: string
}

/** 热点风向 AI 查询响应摘要 */
export interface HotspotAiQueryResult {
  period: HotspotPeriod
  /** 权威数据时间（实时拉取或降级快照） */
  dataFetchedAt?: string
  /** live=本次实时拉取；stale_snapshot=实时失败后用旧快照 */
  dataSource?: 'live' | 'stale_snapshot'
  liveError?: string | null
  /** 推荐股串行分析结果摘要 */
  stockAnalysis?: { analyzed: number; failed: number } | null
  /** 自动落库股池摘要 */
  poolSync?: {
    conceptsCreated: number
    conceptsUpdated: number
    conceptStocksAdded: number
    poolStocksCreated: number
    poolEtfsCreated: number
    poolSkipped: number
    errors: string[]
  } | null
  /** 刷新并分析后的当前周期推荐（含 analysis） */
  recommends?: Array<{
    sectorName: string
    sectorCode: string | null
    stocks: Array<{
      code: string
      name: string
      changePct: number | null
      analysis: string | null
    }>
    etfs: Array<{ code: string; name: string; changePct: number | null }>
  }>
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
  result: AiModeRunResult
}

/** 大盘指数实时行情（东财 push2 盘中数据） */
export interface HotspotMarketIndexQuote {
  name: string
  /** 最新点位 */
  point: number | null
  /** 涨跌幅 % */
  changePct: number | null
  /** 成交额（元），取不到为 null */
  amount: number | null
}

/** 大盘广度快照（东财盘中实时：指数 + 涨跌家数 + 涨停跌停） */
export interface HotspotMarketBreadth {
  fetchedAt?: string
  source?: string
  /** 行情日期 YYYY-MM-DD */
  dataDate?: string
  /** 行情时间 HH:mm:ss */
  dataTime?: string
  indices: HotspotMarketIndexQuote[]
  breadth: {
    up: number | null
    down: number | null
    flat: number | null
    limitUp: number | null
    limitDown: number | null
  }
}

/** 服务端热点快照 */
export interface HotspotSnapshotResult {
  chart: HotspotsChartBundle | null
  recommend: HotspotsRecommendBundle | null
  market?: HotspotMarketBreadth | null
  chartFetchedAt?: string | null
  recommendFetchedAt?: string | null
}

/** 读取服务端热点快照（定时刷新 / AI 查询落盘后） */
export function getHotspotSnapshot() {
  return get<HotspotSnapshotResult>('/investment/hotspots/snapshot')
}

/** 大盘广度公共接口响应 */
export interface MarketBreadthResult {
  market: HotspotMarketBreadth | null
  /** refresh 接口：true 表示本次刷新失败、返回的是旧快照 */
  stale?: boolean
  error?: string
}

/** 读取大盘广度快照（指数/涨跌家数/涨停跌停，关键公共接口） */
export function getMarketBreadth() {
  return get<MarketBreadthResult>('/investment/market/breadth')
}

/** 强制实时刷新大盘广度（含完整性校验 + 最多 10 次重试） */
export function refreshMarketBreadth() {
  return post<MarketBreadthResult>('/investment/market/breadth/refresh', {})
}

/** 调用热点风向 AI 查询（含实时拉数 + 串行荐股分析，超时放宽到 30 分钟） */
export function aiQueryHotspots(data: HotspotAiQueryDto) {
  return post<HotspotAiQueryResult>('/investment/hotspots/ai-query', data, { timeout: 1800000 })
}

/** 统一复盘周期：周复盘 / 月复盘 */
export type ReviewPeriod = 'week' | 'month'

/** 统一周期复盘融合输出结构（三大块 + 决策摘要/个股评分/操作策略精华；缺失字段显示「暂无法确认」） */
export interface WeeklyAnalysisReportData {
  /** 复盘周期 week|month */
  period?: ReviewPeriod
  /** 报告日期 YYYY-MM-DD */
  reportDate?: string
  /** 回顾窗口起止 */
  periodRange?: { start?: string; end?: string }
  /** 块A：全市场热点板块/题材 */
  hotspotSectors?: {
    overview?: string
    topSectors?: Array<{ name?: string; code?: string; changePct?: string; theme?: string; logic?: string }>
    rotation?: string
  }
  /** 块B：自选关注池个股区间统计 */
  watchlistStats?: {
    summary?: string
    stocks?: Array<{ code?: string; name?: string; periodReturn?: string; volatility?: string; maxDrawdown?: string; vsMarket?: string; comment?: string }>
    comparison?: string
  }
  /** 块C：未来事件/政策/催化 + 跟踪方向（events/suggestedEvents 由服务端确定性注入） */
  forwardEvents?: {
    events?: Array<{ date?: string; title?: string; type?: string; impact?: string; sources?: string[] }>
    suggestedEvents?: Array<{ date?: string; title?: string; type?: string; impact?: string; suggestedTarget?: 'calendar' | 'memo' }>
    trackingDirection?: string
    focusTargets?: Array<{ code?: string; name?: string; reason?: string }>
  }
  /** ① 决策摘要 */
  decisionSummary?: {
    /** 看多 | 看空 | 震荡 */
    direction?: string
    /** 高 | 中 | 低 */
    riskLevel?: string
    /** 建议仓位，如 "50%" */
    suggestedPosition?: string
    /** 核心区间，如 "上证 3200~3280" */
    coreRange?: string
    /** 领涨方向 */
    leadingSector?: string
    /** 回避方向 */
    avoidSector?: string
  }
  /** ② 五维数据速览 */
  fiveDimensions?: {
    /** 市场概览 */
    marketOverview?: string
    /** 周线技术 */
    weeklyTech?: string
    /** 政策与事件 */
    policyNews?: string
    /** 资金情绪 */
    capitalSentiment?: string
  }
  /** ③ 市场多空辩论 */
  bullBearDebate?: {
    /** 多头理由 */
    bullReasons?: string[]
    /** 空头理由 */
    bearReasons?: string[]
    /** 研究主管判决 */
    verdict?: string
  }
  /** ④ 风险评估 */
  riskAssessment?: {
    /** 激进派 */
    aggressive?: string
    /** 保守派 */
    conservative?: string
    /** 中性派 */
    neutral?: string
    /** 风险主管裁决 */
    verdict?: string
  }
  /** ⑤ 个股深度分析 */
  stockAnalysis?: Array<{
    code?: string
    name?: string
    /** 标签，如 "龙头,长期" */
    tags?: string
    /** 优先级，如 "高优" */
    priority?: string
    /** 周涨幅 */
    weeklyChange?: string
    /** 技术面 */
    trend?: string
    /** 资金面 */
    capital?: string
    /** 催化事件 */
    catalyst?: string
    /** 多空判断 */
    judgment?: string
    /** 操作建议 */
    suggestion?: string
  }>
  /** ⑥ 个股综合评分（0-10，合格线 6.0） */
  stockScores?: Array<{
    code?: string
    name?: string
    /** 趋势(25%) */
    trend?: number
    /** 估值(20%) */
    valuation?: number
    /** 资金(20%) */
    capital?: number
    /** 催化(15%) */
    catalyst?: number
    /** 风险(20%) */
    risk?: number
    /** 加权总分 */
    total?: number
    /** 评级，如 "积极关注" */
    rating?: string
  }>
  /** ⑦ 下周操作策略（旧结构，兼容历史报告） */
  nextWeekStrategy?: {
    /** 持仓比例 */
    positionRatio?: string
    /** 进攻方向 */
    attackDirection?: string
    /** 防御方向 */
    defenseDirection?: string
    /** 关键观察点 */
    keyObservations?: string[]
  }
  /** ⑥ 操作策略（统一复盘，泛化下周/下月） */
  nextPeriodStrategy?: {
    positionRatio?: string
    attackDirection?: string
    defenseDirection?: string
    keyObservations?: string[]
  }
}

/** 周分析报告结果 */
export interface WeeklyAnalysisResult {
  period: HotspotPeriod
  /** 权威数据时间（实时拉取或降级快照） */
  dataFetchedAt?: string
  /** live=本次实时拉取；stale_snapshot=实时失败后用旧快照 */
  dataSource?: 'live' | 'stale_snapshot'
  liveError?: string | null
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
  result: AiModeRunResult
}

/** 调用统一周期复盘 AI 查询（period=week|month，刷新对应周期数据 + 融合报告，超时放宽到 30 分钟） */
export function weeklyAnalysisHotspots(data: { question?: string; period?: ReviewPeriod }) {
  return post<WeeklyAnalysisResult>('/investment/hotspots/weekly-analysis', data, { timeout: 1800000 })
}

/** 周分析报告落库记录（定时/手动生成，供首页卡片加载） */
export interface WeeklyAnalysisRunRecord {
  /** 执行日 YYYY-MM-DD */
  planDate: string
  /** 复盘周期 week|month */
  period?: ReviewPeriod
  /** SCHEDULE=定时 / MANUAL=手动 */
  source: 'SCHEDULE' | 'MANUAL'
  /** 权威数据时间 */
  dataFetchedAt?: string | null
  /** live=实时拉取；stale_snapshot=降级旧快照 */
  dataSource?: 'live' | 'stale_snapshot' | null
  usedAiMode?: { id: number; modeName: string } | null
  usedAiModel?: { id: number; modelName: string } | null
  /** 固定 JSON 报告（parseResult） */
  report: WeeklyAnalysisReportData | null
  /** 原文（JSON 解析失败时降级展示） */
  rawResult?: string | null
  status: 'DONE' | 'ERROR'
  errorMessage?: string | null
  /** 报告生成时间（后端 created_at） */
  generatedAt?: string | null
}

/** 读取最近一次指定周期的复盘报告（定时/手动落库结果） */
export function getLatestWeeklyAnalysis(period: ReviewPeriod = 'week') {
  return get<{ run: WeeklyAnalysisRunRecord | null }>('/investment/hotspots/weekly-analysis/latest', { period })
}
