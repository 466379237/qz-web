import { get } from './request'

/** 最近交易日查询结果 */
export interface LatestTradingDayResult {
  /** 最近交易日 YYYY-MM-DD（当天非交易日时为上一个交易日） */
  date: string
}

/** 获取最近交易日（当天为交易日返回当天，否则返回上一个交易日） */
export function getLatestTradingDay(date?: string) {
  return get<LatestTradingDayResult>('/trading-calendar/latest', date ? { date } : undefined)
}
