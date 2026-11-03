/**
 * 投资板块 API
 * 用户从概念板块库中多选投资方向（1~5 个，用户级单一选择，不按月隔离）
 */
import { get, post, put } from './request'
import type {
  ApiResponse,
  MonthlySectorSelectionItem,
  SaveMonthlySectorSelectionDto,
  SectorHeatItem,
  SectorMa38IndicatorItem,
  SectorMa38Indicators,
  SectorMa38ScoreHistoryItem,
} from '@/types'

/** 查询用户已选投资板块 */
export function getMonthlySectorSelections() {
  return get<MonthlySectorSelectionItem[]>('/monthly-sectors')
}

/** 保存投资板块（替换式，conceptIds 为完整选择） */
export function saveMonthlySectorSelections(data: SaveMonthlySectorSelectionDto) {
  return put<MonthlySectorSelectionItem[]>('/monthly-sectors', data)
}

/** 登录后板块38评分预热（后端按 sys_configs.ma38_auto_query 开关决定是否真正启动后台查询） */
export function warmupSectorMa38() {
  return post<{ started: boolean; reason?: string }>('/monthly-sectors/ma38-warmup', {})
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
 *  date：复盘日期（YYYY-MM-DD），后端按该日期精确读库/计算/落库（K线截断到该日）；
 *  该日无数据时后端自动强制重算并落库，首次耗时可超全局 15s，故单独设 300s 超时避免 ERR_ABORTED
 *  readOnly：为 true 时后端仅读已落库最近一次评分（首页板块评分卡片用），不触发任何计算/外部请求，无数据返回 [] */
export function getSectorMa38Indicators(stockCodes?: string[], force?: boolean, date?: string, readOnly?: boolean) {
  return get<SectorMa38IndicatorItem[]>('/monthly-sectors/ma38-indicators', {
    stockCodes: stockCodes?.length ? stockCodes.join(',') : undefined,
    force: force ? '1' : undefined,
    date: date || undefined,
    readOnly: readOnly ? '1' : undefined,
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

/** 读取某板块已落库的K线序列（点击板块名弹窗渲染K线+MA3/MA8）
 *  date：复盘日期（YYYY-MM-DD），后端取 ≤ 该日期且含K线的最新一条记录 */
export function getSectorMa38Kline(conceptId: number, date?: string) {
  return get<{
    conceptId: number
    conceptName: string
    boardCode: string | null
    tradeDate: string | null
    klines: SectorMa38KlineBar[] | null
  } | null>('/monthly-sectors/ma38-kline', { conceptId, date: date || undefined })
}

/** 板块成分股（代码 + 名称） */
export interface SectorMemberItem {
  stockCode: string
  stockName: string
}

/** 板块成分股名单（K线弹窗点击「成分 N 只」时按需拉取）
 *  妙想 query 优先（概念指数精确成分）、选股接口兜底（行业板块）；
 *  total 可能大于 members.length（选股接口单次最多返回 200 条） */
export function getSectorMa38Members(boardCode: string | null | undefined, name: string) {
  return get<{
    boardCode: string | null
    name: string
    total: number
    source: 'mx-index' | 'mx-screen'
    members: SectorMemberItem[]
  }>('/monthly-sectors/ma38-members', {
    boardCode: boardCode || undefined,
    name,
  }, { timeout: 60000 })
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

/** 单/多板块手动重算（无法获取数据的板块手动重触发），成功后返回这些板块的最新状态供就地更新
 *  date：复盘日期（YYYY-MM-DD，可空）；单板块合成也可能偏慢，沿用 300s 超时 */
export function retrySectorMa38Scores(conceptIds: number[], date?: string) {
  return post<Array<{ conceptId: number; name: string; boardCode: string | null; stockCount: number; indicators: SectorMa38Indicators | null; dataStatus: 'ok' | 'no_data'; dataSource?: 'mx' | 'eastmoney' | null }>>(
    '/monthly-sectors/ma38-retry',
    { conceptIds, date: date || undefined },
    { timeout: 300000 },
  )
}

/** 某板块的38评分落库记录（按交易日倒序，含每日热度分值），供「加分项明细」弹窗列表 */
export function getSectorMa38ScoreHistory(conceptId: number) {
  return get<SectorMa38ScoreHistoryItem[]>('/monthly-sectors/ma38-score-history', { conceptId })
}

/** 删除某板块某交易日的38评分记录 + 该日热度分值记录（热度为全市场公共数据，删除后影响所有热度聚合口径） */
export function deleteSectorMa38ScoreRecord(conceptId: number, tradeDate: string) {
  return post<{ scoreDeleted: number; heatDeleted: number }>('/monthly-sectors/ma38-score-delete', {
    conceptId,
    tradeDate,
  })
}
