import { get } from './request'

/** 单根K线数据结构（东方财富日K） */
export interface StockKline {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
  amount: number
}

/** 获取股票历史K线（东方财富，日K OHLC，供蜡烛图展示） */
export function getStockKline(stockCode: string, limit = 120) {
  return get<{ stockCode: string; klines: StockKline[] }>(`/holdings/kline/${stockCode}`, { limit })
}
