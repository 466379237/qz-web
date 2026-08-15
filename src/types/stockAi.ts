/** 四角色观点 */
export interface StockAiRoleViews {
  long?: string
  short?: string
  industry?: string
  volume?: string
}

/** AI 股票指标分析（BOLL/MACD/KDJ/SKDJ，基于服务端权威技术指标快照判断） */
export interface StockAiIndicatorAnalysis {
  boll?: string | null
  macd?: string | null
  kdj?: string | null
  skdj?: string | null
}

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
    indicatorAnalysis:
      s.indicatorAnalysis && typeof s.indicatorAnalysis === 'object'
        ? {
            boll: s.indicatorAnalysis.boll != null ? String(s.indicatorAnalysis.boll) : null,
            macd: s.indicatorAnalysis.macd != null ? String(s.indicatorAnalysis.macd) : null,
            kdj: s.indicatorAnalysis.kdj != null ? String(s.indicatorAnalysis.kdj) : null,
            skdj: s.indicatorAnalysis.skdj != null ? String(s.indicatorAnalysis.skdj) : null,
          }
        : null,
  }
}
