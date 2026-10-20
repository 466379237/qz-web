/**
 * reviewRules.js 的类型声明
 * （规则实现保持纯 JS 以便直接单测；此处给 TS 侧调用方提供签名，
 *   避免 `import ... from '*.js'` 触发 TS7016 隐式 any）
 */

/** 单条门禁问题 */
export interface ReviewIssue {
  /** 规则 key（stopLoss / gridBase / note ...） */
  key: string
  /** 规则中文名（弹窗展示） */
  label: string
  /** 定位锚点（对应卡片 data-toc-key） */
  anchor?: string
  stockCode: string
  stockName?: string
  /** 具体原因文案 */
  reason: string
}

/** 按股票分组后的问题块 */
export interface ReviewIssueGroup {
  stockCode: string
  stockName?: string
  items: ReviewIssue[]
}

/** 规则命中后的定位锚点表 */
export declare const ISSUE_ANCHOR: Record<string, string>

/** 规则表 */
export declare const REVIEW_RULES: Array<{
  key: string
  label: string
  scope: 'stock' | 'currentOnly'
  check: (holding: any, ctx: any) => { reason: string } | null
}>

/** 跑一遍规则表，返回全部问题 */
export declare function runReviewRules(ctx: any): ReviewIssue[]

/** 把问题按股票分组 */
export declare function groupIssuesByStock(issues?: ReviewIssue[]): ReviewIssueGroup[]
