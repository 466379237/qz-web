import { post } from './request'
import type { AiModeRunResult } from '@/types'
import type { HotspotPeriod } from '@/views/investment/hotspotsChartData'

/** 热点风向 AI 查询请求 */
export interface HotspotAiQueryDto {
  period?: HotspotPeriod
  question?: string
}

/** 热点风向 AI 查询响应摘要 */
export interface HotspotAiQueryResult {
  period: HotspotPeriod
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
  result: AiModeRunResult
}

/** 调用热点风向 AI 查询（超时放宽，与 AI 模式调试一致） */
export function aiQueryHotspots(data: HotspotAiQueryDto) {
  return post<HotspotAiQueryResult>('/investment/hotspots/ai-query', data, { timeout: 180000 })
}
