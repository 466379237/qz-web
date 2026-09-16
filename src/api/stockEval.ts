import { post, get } from './request'
import type { AiModeRunResult } from '@/types'
import type { StockAiAssessmentStock } from '@/types/stockAi'

/** 股票测评 AI 查询请求 */
export interface StockEvalAiQueryDto {
  keyword: string
}

/** 测评固定结构化字段（与复盘共用展示结构） */
export type StockEvalParsed = StockAiAssessmentStock

/** 复盘兼容包络 */
export interface StockAiBundle {
  summary?: Record<string, any> | null
  stocks: Record<string, any>[]
  overallAnalysis?: string
  suggestions?: string[]
}

/** 股票测评 AI 查询响应 */
export interface StockEvalAiQueryResult {
  keyword: string
  usedAiMode: { id: number; modeName: string }
  usedAiModel: { id: number; modelName: string }
  result: AiModeRunResult
  parsed: StockEvalParsed | null
  bundle: StockAiBundle | null
  parseOk: boolean
  parseMessage: string
}

/** 调用股票测评 AI 查询（超时放宽；多 Agent 更慢） */
export function aiQueryStockEval(data: StockEvalAiQueryDto) {
  return post<StockEvalAiQueryResult>('/investment/stocks/ai-query', data, { timeout: 300000 })
}

/** 个股各战法方向明细（落库 stock_strategy_direction，供个股详情信号栏合并方向展示） */
export interface StockStrategyDirectionItem {
  strategyKey: string
  strategyName: string | null
  signal: string | null
  direction: '看涨' | '看跌' | '中性' | string | null
}

/** 个股战法方向查询结果 */
export interface StockStrategyDirectionResult {
  code: string
  list: StockStrategyDirectionItem[]
}

/** 查询个股各战法方向 */
export function getStrategyDirection(code: string) {
  return get<StockStrategyDirectionResult>('/investment/stocks/strategy-direction', { code })
}
