import { get } from './request'

/** 单条公告/资讯类型（与后端 StockRecentNewsItem 保持一致） */
export type StockNewsType = 'NOTICE' | 'NEWS' | 'RESEARCH' | 'INV_NEWS' | 'OTHER'

/** 单条近3天公告 / 重要资讯条目 */
export interface StockRecentNewsItem {
  /** 标题 */
  title: string
  /** 发布日期 YYYY-MM-DD */
  date: string
  /** 类型 */
  type: StockNewsType
  /** 摘要（正文前 N 字符，末尾省略号可能有） */
  summary: string
  /** 机构名称，研报类型时有值 */
  institution?: string | null
  /** 研报评级，研报类型时有值 */
  rating?: string | null
  /** 原始链接/来源 */
  sourceUrl?: string | null
}

/** 近3天公告 / 重要资讯 完整返回结构 */
export interface StockRecentNewsResult {
  stockCode: string
  stockName: string
  /** 实际使用的妙想查询语句（debug 用） */
  query: string
  /** 总耗时 ms */
  costMs: number
  /** 有效条目数 */
  total: number
  items: StockRecentNewsItem[]
}

/**
 * 查询股票近 N 天公告/重要资讯
 * @param stockCode 6 位股票代码
 * @param days 近几天（1~7），默认 3
 */
export function getStockRecentNews(stockCode: string, days = 3) {
  return get<StockRecentNewsResult>(`/stocks/${stockCode}/recent-news`, { days })
}
