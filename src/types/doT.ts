/**
 * 日内做T 前端类型（与 qz-backend /api/v1/do-t 响应字段逐字对齐）
 *
 * 约定：价格/金额由后端返回数字（未格式化），前端只做展示格式化，不二次取整；
 * 列表接口为瘦投影，部分审计字段（holdingQtyAtOpen 等）可能缺省，故标为可选。
 */

export type DoTDirection = 'SELL_FIRST' | 'BUY_FIRST'
export type DoTSide = 'BUY' | 'SELL'
export type DoTLeg = 'OPEN' | 'CLOSE'
export type DoTStatus = 'OPEN' | 'PARTIAL' | 'FILLED' | 'ABANDONED' | 'EXPIRED'
export type DoTConditionOrderStatus = 'NONE' | 'PENDING' | 'PLACED' | 'CANCELLED'
export type DoTSecurityType = 'STOCK' | 'ETF' | 'CB'
export type DoTTargetMode = 'RATE' | 'AMOUNT'

/** 单边费用明细（元） */
export interface DoTFee {
  commission: number
  stamp: number
  transfer: number
  other: number
  total: number
}

/** 做T 主记录（首腿一条） */
export interface DoTRecord {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  securityType: DoTSecurityType
  tradeDate: string
  direction: DoTDirection
  openSide: DoTSide
  openPrice: number
  openQty: number
  openAmount: number
  openTime: string
  openSource?: string
  openFee: DoTFee
  feeOverride?: boolean
  targetMode: DoTTargetMode
  targetRate: number | null
  targetAmount: number | null
  breakevenClosePrice: number
  targetClosePrice: number
  holdingQtyAtOpen?: number | null
  frozenQtyAtOpen?: number | null
  availableQtyAtOpen?: number | null
  availableCashAtOpen?: number | null
  positionRatioAfterOpen?: number | null
  closeQty: number
  remainingQty: number
  closeAvgPrice: number | null
  closeAmount: number
  closeFee: number
  closeTime: string | null
  status: DoTStatus
  realizedProfit: number | null
  realizedProfitRate: number | null
  costDilution: number | null
  closePrice?: number | null
  forcedByUser?: boolean
  sourceChannel?: string
  conditionOrderStatus: DoTConditionOrderStatus
  conditionOrderNote: string | null
  conditionOrderUpdatedAt: string | null
  note: string | null
  createdAt: string | null
  updatedAt: string | null
}

/** 成交明细（首腿/第二腿分笔） */
export interface DoTFill {
  id: number
  uuid: string
  leg: DoTLeg
  side: DoTSide
  price: number
  qty: number
  amount: number
  fee: DoTFee
  filledAt: string | null
  source: string
  note: string | null
}

/** 条件单标记流水 */
export interface DoTConditionLog {
  fromStatus: DoTConditionOrderStatus
  toStatus: DoTConditionOrderStatus
  note: string | null
  batchId: string | null
  operatedBy: number
  operatedAt: string | null
}

/** 详情（创建/编辑/登记第二腿均返回该结构） */
export interface DoTRecordDetail {
  duplicated: boolean
  record: DoTRecord
  fills: DoTFill[]
  conditionLogs: DoTConditionLog[]
}

/** 列表分页 */
export interface DoTListResult {
  list: DoTRecord[]
  total: number
  page: number
  pageSize: number
}

/** 统计摘要 */
export interface DoTStats {
  pendingBuy: number
  pendingSell: number
  closed: number
  noConditionOrder: number
  netProfit: number
}

/** 配置项回显 */
export interface DoTConfigItem {
  key: string
  name: string
  description: string
  defaultValue: string
  value: string
  source: 'db' | 'default'
}

export interface DoTConfigResult {
  group: string
  items: DoTConfigItem[]
}

/** 列表查询参数 */
export interface DoTListQuery {
  page?: number
  pageSize?: number
  direction?: DoTDirection
  status?: DoTStatus
  stockCode?: string
  conditionOrderStatus?: DoTConditionOrderStatus
  dateFrom?: string
  dateTo?: string
  sortField?: 'openTime' | 'tradeDate' | 'createdAt' | 'realizedProfit' | 'openAmount'
  sortOrder?: 'asc' | 'desc'
}

/** 首腿创建/编辑入参（与后端 DoTDraftSchema 对齐） */
export interface DoTCreatePayload {
  direction: DoTDirection
  stockCode: string
  stockName?: string
  securityType?: DoTSecurityType
  openPrice: number
  openQty: number
  openTime?: string
  availableCash?: number
  targetMode: DoTTargetMode
  targetRate?: number
  targetAmount?: number
  fees?: {
    commission?: number
    stamp?: number
    transfer?: number
    other?: number
  }
  note?: string
  force?: boolean
}

/** 第二腿登记入参 */
export interface DoTAddFillPayload {
  /** 可省略（后端按方向自动锁定），前端显式传便于排查 */
  side?: DoTSide
  price: number
  qty: number
  filledAt?: string
  note?: string
}

/** 条件单标记入参 */
export interface DoTMarkConditionPayload {
  id?: number
  ids?: number[]
  status: DoTConditionOrderStatus
  note?: string
}

export interface DoTMarkConditionResult {
  batchId: string | null
  updatedIds: number[]
  failed: Array<{ id: number; reason: string }>
}

/**
 * 条件单标记的前端结果包装
 * 为什么需要：后端失败时以 code+data.missingIds 返回并整批回滚，
 * 弹窗必须原样展示 missingIds，不能只拿到一个笼统的失败提示。
 */
export interface DoTMarkConditionOutcome {
  ok: boolean
  data: DoTMarkConditionResult | null
  code: number
  message: string
  missingIds: number[]
}

/* ==================== 做T 监听名单（「准备做T」股票，P1 候选集合） ==================== */

/** 监听名单项（后端瘦投影） */
export interface DoTWatchItem {
  id: number
  stockCode: string
  stockName: string
  note: string | null
  /** 目标买入价（可选，P0 仅展示，不触发提醒） */
  targetPrice: number | null
  /** 今日是否已有做T 记录（自然日口径，非交易日恒为 false） */
  hasTodayRecord: boolean
  createdAt: string | null
  updatedAt: string | null
}

export interface DoTWatchListResult {
  list: DoTWatchItem[]
  total: number
  /** 名单上限（来自 do_t_watch_max，默认 50） */
  max: number
}

/** 新增监听入参（名称缺失时由后端解析） */
export interface DoTWatchCreatePayload {
  stockCode: string
  stockName?: string
  note?: string
  targetPrice?: number | null
}

/** 修改监听入参（只传需要改的字段；note/targetPrice 传 null 表示清空） */
export interface DoTWatchUpdatePayload {
  note?: string | null
  targetPrice?: number | null
}

/** 新增返回（duplicated=true 表示已在名单中，未新增行） */
export interface DoTWatchCreateResult {
  duplicated: boolean
  item: DoTWatchItem
}
