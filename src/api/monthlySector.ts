/**
 * 本月投资板块 API
 * 用户按月从概念板块库中多选投资方向（1~5 个）
 */
import { get, post, put } from './request'
import type {
  ApiResponse,
  MonthlySectorSelectionItem,
  SaveMonthlySectorSelectionDto,
  SectorHeatItem,
  SectorMa38IndicatorItem,
} from '@/types'

/** 查询某年月的已选投资板块 */
export function getMonthlySectorSelections(params: { year: number; month: number }) {
  return get<MonthlySectorSelectionItem[]>('/monthly-sectors', params)
}

/** 保存某年月的投资板块（替换式，conceptIds 为该月完整选择） */
export function saveMonthlySectorSelections(data: SaveMonthlySectorSelectionDto) {
  return put<MonthlySectorSelectionItem[]>('/monthly-sectors', data)
}

/** 概念板块热度列表（有效期窗口内积分，可为负）；lastScoredAt=最近一次打分时间 */
export function getMonthlySectorHeat() {
  return get<SectorHeatItem[]>('/monthly-sectors/heat') as Promise<
    ApiResponse<SectorHeatItem[]> & { lastScoredAt?: string | null }
  >
}

/** 全部概念板块38指标（个人复盘先板块后个股的板块评分总览）
 *  stockCodes：当前持仓股代码列表，后端据此 backfill 补充持仓板块
 *  force：为 true 时强制重算（绕过后端读库优先，从数据源重新拉取计算），供「手动查询」按钮使用
 *  默认后端读库优先（已落库全量则直接返回）；否则全量并发计算板块评分并落库，
 *  首次耗时可超全局 15s，故单独设 300s 超时避免 ERR_ABORTED */
export function getSectorMa38Indicators(stockCodes?: string[], force?: boolean) {
  return get<SectorMa38IndicatorItem[]>('/monthly-sectors/ma38-indicators', {
    stockCodes: stockCodes?.length ? stockCodes.join(',') : undefined,
    force: force ? '1' : undefined,
  }, { timeout: 300000 })
}

/** 板块K线单根（与后端 kline_json 序列元素一致） */
export interface SectorMa38KlineBar {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
  amount: number
}

/** 读取某板块已落库的K线序列（点击板块名弹窗渲染K线+MA3/MA8） */
export function getSectorMa38Kline(conceptId: number) {
  return get<{
    conceptId: number
    conceptName: string
    boardCode: string | null
    tradeDate: string | null
    klines: SectorMa38KlineBar[] | null
  } | null>('/monthly-sectors/ma38-kline', { conceptId })
}

/** 保存全部概念板块38评分（个人复盘完成后落库，幂等） */
export function saveSectorMa38Scores(data: {
  tradeDate: string
  items: Array<{
    conceptId: number
    conceptName: string
    conceptCode?: string | null
    totalScore: number
    goldenCross?: number | null
    trend?: number | null
    trendScope?: number | null
    newHighLow?: number | null
    highLow?: number | null
    closePrice?: number | null
    ma3?: number | null
    ma8?: number | null
    diffPct?: number | null
  }>
}) {
  return post<{ written: number; tradeDate: string }>('/monthly-sectors/ma38-scores', data)
}
