import { get } from './request'

/**
 * 使用分析（/settings/analytics）
 *
 * 权限：后端白名单（ANALYTICS_ALLOWED_USERS）控制，非白名单账号调用返回 403。
 * 当前后端为占位实现（ready=false），埋点表接入后字段含义见 reports/04 第 6.3 节。
 */

export interface AnalyticsKpi {
  /** 会话数 */
  sessions: number
  /** 平均会话时长（秒） */
  avgSessionSec: number
  /** 总有效停留（秒，已扣除切后台时间） */
  totalActiveSec: number
  /** 复盘完成次数 */
  reviewFinish: number
  /** 页面浏览总数 */
  pageViews?: number
}

export interface AnalyticsPageRow {
  page: string
  /** 中文页面名（上报时带的 meta.title；老数据可能缺失，前端会用路由表兜底） */
  title?: string
  pv: number
  avgSec: number
  totalSec: number
}

export interface AnalyticsEventRow {
  event: string
  count: number
  sessions: number
}

export interface AnalyticsCtrRow {
  target: string
  expose: number
  click: number
  /** 百分比，0-100 */
  ctr: number
}

export interface AnalyticsConsumption {
  codes: Array<{ code: string; count: number }>
  periods: Array<{ period: string; count: number }>
}

export interface AnalyticsFunnelRow {
  step: string
  sessions: number
  avgSec: number
}

export interface AnalyticsHealth {
  slow: Array<{ path: string; count: number; avgMs: number; maxMs: number }>
  errors: Array<{ message: string; count: number; lastAt: string }>
}

export interface AnalyticsSummary {
  days: number
  scope: 'self' | 'all'
  /** false = 数据源（analytics_events）尚未接入或查询失败 */
  ready: boolean
  /** ready=false 时的错误摘要（仅排查用） */
  error?: string
  kpi: AnalyticsKpi | null
  /** [周几索引 0-6, 小时 0-23, 会话数] */
  heatmap: Array<[number, number, number]>
  pages: AnalyticsPageRow[]
  events: AnalyticsEventRow[]
  ctr: AnalyticsCtrRow[]
  consumption: AnalyticsConsumption | null
  funnel: AnalyticsFunnelRow[]
  health: AnalyticsHealth | null
}

/** 汇总数据：一次拉齐 8 个块 */
export function getAnalyticsSummary(params?: { days?: number; scope?: 'self' | 'all' }) {
  return get<AnalyticsSummary>('/analytics/summary', params)
}
