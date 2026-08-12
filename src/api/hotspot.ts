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

/** 服务端热点快照 */
export interface HotspotSnapshotResult {
  chart: HotspotsChartBundle | null
  recommend: HotspotsRecommendBundle | null
  chartFetchedAt?: string | null
  recommendFetchedAt?: string | null
}

/** 读取服务端热点快照（定时刷新 / AI 查询落盘后） */
export function getHotspotSnapshot() {
  return get<HotspotSnapshotResult>('/investment/hotspots/snapshot')
}

/** 调用热点风向 AI 查询（含实时拉数 + 串行荐股分析，超时放宽到 30 分钟） */
export function aiQueryHotspots(data: HotspotAiQueryDto) {
  return post<HotspotAiQueryResult>('/investment/hotspots/ai-query', data, { timeout: 1800000 })
}
