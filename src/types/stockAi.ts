/** 四角色观点 */
export interface StockAiRoleViews {
  long?: string
  short?: string
  industry?: string
  volume?: string
}

/** AI 按功能维度输出的股票指标分析项 */
export interface StockAiIndicatorItem {
  /** 固定键：trend|support|reversal|volatility|volume|divergence */
  dimension: string
  /** 该维度综合白话分析（≤50字，基于服务端权威技术指标快照判断） */
  analysis?: string | null
}

/** AI 按战法维度输出的股票指标分析项（数值由服务端权威回写，AI 只写白话） */
export interface StockAiStrategyItem {
  /** 固定键：pullbackLine|ma3ma8 */
  dimension: string
  /** 该战法维度白话分析（≤50字，基于服务端战法维度权威快照判断） */
  analysis?: string | null
  /** 回跌线套餐：警戒价（服务端权威回写） */
  warningPrice?: number | null
  /** 回跌线套餐：撤离价（服务端权威回写） */
  withdrawalPrice?: number | null
  /** 现价（服务端权威回写） */
  close?: number | null
  /** 38战法：3日平均价（服务端权威回写） */
  ma3?: number | null
  /** 38战法：8日平均价（服务端权威回写） */
  ma8?: number | null
  /** 38战法：3日线与8日线上下关系状态描述 */
  state?: string | null
  /** 38战法：近期交叉信号描述（金叉/死叉） */
  cross?: string | null
  /** 38战法：MA3 相对 MA8 相差百分比（(MA3-MA8)/MA8*100，正=多头） */
  diffPct?: number | null
  /** 38战法：最近一次历史相差百分比（用于对比放大/缩小） */
  prevDiffPct?: number | null
  /** 38战法：较昨日 放大/缩小/持平 */
  diffChange?: '放大' | '缩小' | '持平' | string | null
  /** 战法方向（服务端权威推导）：看涨/看跌/中性，null=无（如自建战法） */
  direction?: '看涨' | '看跌' | '中性' | string | null
}

/** 战法维度分析数组 */
export type StockAiStrategyAnalysis = StockAiStrategyItem[] | null

/**
 * AI 股票指标分析
 * 新格式：6 个功能维度数组；兼容旧格式：{ boll, macd, kdj, skdj } 对象
 */
export type StockAiIndicatorAnalysis = StockAiIndicatorItem[] | Record<string, any> | null

/**
 * 复盘 / 股票测评共用的单股 AI 评估展示结构
 */
export interface StockAiAssessmentStock {
  code?: string
  name?: string
  price?: number | null
  changePct?: number | null
  volume?: string
  volumeChange?: string
  industry?: string
  dataDate?: string
  summary?: string
  assessment?: string
  advice?: string
  sectorAnalysis?: string
  sectorLinked?: string
  trendAnalysis?: string
  mainForceAnalysis?: string
  priceStabilized?: string
  suggest?: string
  reason?: string
  roleViews?: StockAiRoleViews | null
  indicatorAnalysis?: StockAiIndicatorAnalysis | null
  /** 按战法维度的指标分析（pullbackLine 回跌线套餐 / ma3ma8 38战法） */
  strategyAnalysis?: StockAiStrategyAnalysis | null
  /** 股东户数（本次，服务端权威回写） */
  holderNum?: number | null
  /** 股东户数较上期增减（绝对数） */
  holderNumChange?: number | null
  /** 股东户数增减百分比（%，负=减少/筹码集中） */
  holderNumRatio?: number | null
  /** 股东户数统计截止日 */
  holderDataDate?: string
  /** 融资余额（元，服务端权威回写） */
  marginBalance?: number | null
  /** 融资余额环比变化（%，较前一交易日，正=上升） */
  marginBalanceChangePct?: number | null
  /** 融资买入额（元，服务端权威回写） */
  marginBuy?: number | null
  /** 融券余额（元，服务端权威回写） */
  shortBalance?: number | null
  /** 融资融券统计日期 */
  marginDataDate?: string
}

/** 从复盘 aiReviewResult.stocks[] 项 + holding 字段合并为展示结构 */
export function mapToStockAiAssessment(
  stock: Record<string, any> | null | undefined,
  holding?: { aiAnalysis?: string | null; aiSuggestion?: string | null; stockCode?: string; stockName?: string } | null,
): StockAiAssessmentStock | null {
  if (!stock && !holding?.aiAnalysis && !holding?.aiSuggestion) return null
  const s = stock || {}
  const assessment = String(s.assessment || s.summary || holding?.aiAnalysis || '').trim()
  const advice = String(s.advice || holding?.aiSuggestion || '').trim()
  const reason = String(s.reason || '').trim()
  return {
    code: String(s.code || holding?.stockCode || ''),
    name: String(s.name || holding?.stockName || ''),
    price: s.price ?? s.currentPrice ?? null,
    changePct: s.changePct ?? null,
    volume: s.volume != null ? String(s.volume) : '',
    volumeChange: s.volumeChange != null ? String(s.volumeChange) : '',
    industry: s.industry != null ? String(s.industry) : '',
    dataDate: s.dataDate != null ? String(s.dataDate) : '',
    summary: assessment,
    assessment,
    advice,
    sectorAnalysis: s.sectorAnalysis != null ? String(s.sectorAnalysis) : '',
    sectorLinked: s.sectorLinked != null ? String(s.sectorLinked) : '',
    trendAnalysis: s.trendAnalysis != null ? String(s.trendAnalysis) : '',
    mainForceAnalysis: s.mainForceAnalysis != null ? String(s.mainForceAnalysis) : '',
    priceStabilized: s.priceStabilized != null ? String(s.priceStabilized) : '',
    suggest: s.suggest != null ? String(s.suggest) : '',
    reason: reason || advice,
    roleViews: s.roleViews && typeof s.roleViews === 'object' ? s.roleViews : null,
    // 新格式为 6 维数组直接透传；旧格式对象也透传（前端回退展示），null 保持 null
    indicatorAnalysis:
      s.indicatorAnalysis && typeof s.indicatorAnalysis === 'object' ? s.indicatorAnalysis : null,
    // 战法维度数组直接透传（服务端已权威回写数值），null 保持 null
    strategyAnalysis: Array.isArray(s.strategyAnalysis) ? s.strategyAnalysis : null,
    // 股东户数（服务端权威回写），无数据为 null
    holderNum: s.holderNum != null && !Number.isNaN(Number(s.holderNum)) ? Number(s.holderNum) : null,
    holderNumChange: s.holderNumChange != null && !Number.isNaN(Number(s.holderNumChange)) ? Number(s.holderNumChange) : null,
    holderNumRatio: s.holderNumRatio != null && !Number.isNaN(Number(s.holderNumRatio)) ? Number(s.holderNumRatio) : null,
    holderDataDate: s.holderDataDate != null ? String(s.holderDataDate) : '',
    // 融资融券（服务端权威回写），无数据为 null
    marginBalance: s.marginBalance != null && !Number.isNaN(Number(s.marginBalance)) ? Number(s.marginBalance) : null,
    marginBalanceChangePct: s.marginBalanceChangePct != null && !Number.isNaN(Number(s.marginBalanceChangePct)) ? Number(s.marginBalanceChangePct) : null,
    marginBuy: s.marginBuy != null && !Number.isNaN(Number(s.marginBuy)) ? Number(s.marginBuy) : null,
    shortBalance: s.shortBalance != null && !Number.isNaN(Number(s.shortBalance)) ? Number(s.shortBalance) : null,
    marginDataDate: s.marginDataDate != null ? String(s.marginDataDate) : '',
  }
}
