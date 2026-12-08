/** 新建复盘-截图识别类型（与后端 reviewImageImport.ts 对齐） */

export type ReviewImageKind = 'holdings' | 'conditions'
export type ConditionCategory = 'GRID' | 'TP_SL' | 'STOP_LOSS' | 'DIP_BUY' | 'PULLBACK_SELL' | 'OTHER'

export interface HoldingImageRow {
  rowNo: number
  stockCode: string
  stockName: string
  quantity: number | null
  availableQty: number | null
  costPrice: number | null
  latestPrice: number | null
  positionPercent: number | null
  pnlRatio: number | null
  pnlAmount: number | null
  truncatedFields: string[]
  /** 前端跨图片唯一键，不来自模型 */
  _key?: string
  _selected?: boolean
}

export interface ConditionImageRow {
  rowNo: number
  sourceOrderKey: string
  statusText: string
  typeText: string
  category: ConditionCategory
  stockCode: string
  stockName: string
  conditionText: string
  orderText: string
  createdAtText: string
  validUntilText: string
  side: 'BUY' | 'SELL' | 'BOTH' | ''
  quantityText: string
  quantityValue: number | null
  quantityMode: 'SHARES' | 'AMOUNT' | 'UNKNOWN'
  basePrice: number | null
  risePct: number | null
  fallPct: number | null
  priceLower: number | null
  priceUpper: number | null
  tpPrice: number | null
  slPrice: number | null
  monitorPrice: number | null
  pullbackPct: number | null
  bouncePct: number | null
  priceModeText: string
  truncatedFields: string[]
  _key?: string
  _selected?: boolean
}

export interface RecognizeReviewImageResult {
  kind: ReviewImageKind
  model: string
  holdings: HoldingImageRow[]
  conditionOrders: ConditionImageRow[]
  warnings: string[]
  fileErrors: Array<{ fileName: string; message: string }>
}

export type ConditionAction = 'CONFIG' | 'GRID' | 'FREEZE' | 'DOT' | 'SKIP'

export interface StockConfigChange {
  field: string
  label: string
  oldValue: string
  newValue: string
}

export interface StockImportPlan {
  key: string
  stockCode: string
  stockName: string
  poolId: number
  changes: StockConfigChange[]
  payload: Record<string, any>
  rowNos: number[]
  warnings: string[]
  duplicateFreeze: boolean
}

export interface DotImportDraft {
  key: string
  rowNo: number
  stockCode: string
  stockName: string
  monitorPrice: number | null
  bouncePct: number | null
  quantity: number | null
  validDays: number
  note: string
  errors: string[]
}

export interface ConditionCommitResult {
  updatedPools: number
  createdDots: number
  duplicatedDots: number
  skippedFreeze: number
  failed: Array<{ key: string; message: string }>
}
