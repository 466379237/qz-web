import { get, post } from './request'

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

/** 一键拉黑数据源返回结构 */
export interface BlacklistNewsSourceResult {
  /** 被拉黑的来源域名（裸域名，小写） */
  domain: string
  /** 来源名称（缺省为域名） */
  label: string
  /** 域名已在黑名单中 */
  duplicated?: boolean
  /** 域名在黑名单中但此前被停用，本次已重新启用 */
  reEnabled?: boolean
}

/**
 * 一键拉黑资讯数据源：把 sourceUrl 的域名写入 news_source_blacklist 字典
 * 后端统一提取域名并失效名单缓存，下次资讯查询立即生效
 * @param sourceUrl 资讯原文链接
 * @param sourceName 来源名称（可选）
 */
export function blacklistNewsSource(sourceUrl: string, sourceName?: string) {
  return post<BlacklistNewsSourceResult>('/stocks/news-source/blacklist', { sourceUrl, sourceName })
}
