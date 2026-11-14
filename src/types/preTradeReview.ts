/**
 * 交易前复习相关类型
 * 与后端 pre-trade-review.service.ts 的返回结构保持一致
 */

/** 内容类型：惨案教训 / 交易规则 */
export type PreTradeReviewCategory = 'LESSON' | 'RULE'

/** 复习时段：上午 / 下午 */
export type PreTradeReviewSession = 'AM' | 'PM'

/** 维护页列表项 */
export interface PreTradeReviewItem {
  id: number
  uuid: string
  category: PreTradeReviewCategory
  title: string
  content: string
  sortOrder: number
  scope: 'ALL' | 'USER'
  enabled: boolean
  /** 北京时间 YYYY-MM-DD HH:mm:ss */
  updatedAt: string
}

/** 维护页新增/编辑提交体 */
export interface PreTradeReviewItemPayload {
  category: PreTradeReviewCategory
  title: string
  content: string
  sortOrder: number
  enabled: boolean
}

/** 维护页列表结果 */
export interface PreTradeReviewListResult {
  list: PreTradeReviewItem[]
  total: number
  page: number
  pageSize: number
  contentVersion: number
}

/** 遮罩内展示的条目（列表接口的精简版） */
export interface PreTradeReviewContentItem {
  id: number
  category: PreTradeReviewCategory
  title: string
  content: string
  sortOrder: number
}

/** 状态接口返回 */
export interface PreTradeReviewStatus {
  serverNowMs: number
  serverNow: string
  tradeDate: string
  isTradingDay: boolean
  featureEnabled: boolean
  forceLogoutEnabled: boolean
  session: PreTradeReviewSession | null
  required: boolean
  reason: 'FEATURE_DISABLED' | 'NOT_TRADING_DAY' | 'OUTSIDE_SESSION' | 'NO_CONTENT' | 'ALREADY_READ' | null
  contentVersion: number
  readAt: string | null
  items: PreTradeReviewContentItem[]
}

/** 已读确认返回 */
export interface PreTradeReviewReadResult {
  tradeDate: string
  session: PreTradeReviewSession
  contentVersion: number
  readAt: string
}
