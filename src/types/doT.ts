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
/** 触发条件：聊天回复或训练条件单带入，空=不设条件 */
export type DoTTriggerMode = 'DIP_BUY' | 'PULLBACK_SELL' | 'RISE_SELL' | 'GRID' | 'TP_SL'

/** 单边费用明细（元） */
export interface DoTFee {
  commission: number
  stamp: number
  transfer: number
  other: number
  total: number
}

/** 列表行情不可用原因（前端据此在 title 里解释为什么显示「-」） */
export type DoTQuoteReason = 'ok' | 'stale' | 'non_session' | 'failed' | 'not_applicable'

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
  /** 首腿登记日期：后端统一返回 YYYY-MM-DD 00:00:00（只登记日期，不含时刻） */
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
  /** 触发条件（可空） */
  triggerMode?: DoTTriggerMode | null
  /** 条件单参数：与股感训练 trigger_params 同名同义 */
  triggerParams?: Record<string, any> | null
  triggerMonitorPrice?: number | null
  triggerPct?: number | null
  triggerTargetPrice?: number | null
  trainingOrderId?: number | null
  note: string | null
  createdAt: string | null
  updatedAt: string | null
  /** 实时行情（仅列表接口回填：当日未完成记录才有；缺失/过期时 currentPrice=null） */
  currentPrice?: number | null
  priceDirection?: 'up' | 'down' | 'flat' | null
  /** 相对昨收的涨跌幅（百分数，如 0.35 表示 0.35%） */
  changePct?: number | null
  quoteReason?: DoTQuoteReason
  quoteTime?: string | null
  /** 浮盈（元）：按现价完成剩余第二腿后的本轮预计净收益 */
  floatProfit?: number | null
  diffTarget?: number | null
  diffBreakeven?: number | null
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

/** 统计摘要（统一列表页统计条；记录侧计数与监听侧计数分开展示） */
export interface DoTStats {
  pendingBuy: number
  pendingSell: number
  closed: number
  abandoned: number
  noConditionOrder: number
  netProfit: number
  monitoring: number
  /** 统一「已过期」= 记录 EXPIRED + 监听过期 */
  expired: number
  recordTotal: number
  watchTotal: number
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
  /** 触发条件（聊天回复或训练条件单带入，可空） */
  triggerMode?: DoTTriggerMode
  /** 条件单参数：与股感训练 trigger_params 同名同义 */
  triggerParams?: Record<string, any> | null
  triggerMonitorPrice?: number
  triggerPct?: number
  triggerTargetPrice?: number
  trainingOrderId?: number
  /** 来源渠道：表单（默认）或聊天确认卡片（后端据此写入 source_channel） */
  source?: 'FORM' | 'CHAT'
}

/** 做T 聊天草稿（与后端 doTChat.service 对齐；缺失项为 null，待追问补全） */
export interface DoTChatDraft {
  direction: DoTDirection | null
  stockCode: string
  stockName: string
  openPrice: number | null
  openQty: number | null
  openTime: string | null
  targetMode: DoTTargetMode
  targetRate: number | null
  availableCash: number | null
}

/** 标的歧义候选（解析到多只时反问用） */
export interface DoTChatCandidate {
  code: string
  name: string
}

/** 缺失项（一次只问一个：stock > direction > qty > price） */
export interface DoTChatMissing {
  field: 'stock' | 'direction' | 'qty' | 'price'
  question: string
}

/** /do-t/chat/parse 返回 */
export interface DoTChatParseResult {
  matched: boolean
  /** 单笔草稿（多笔时为首笔；保留兼容） */
  draft: DoTChatDraft | null
  /** 一句话多笔：每笔一份草稿（单笔时长度 1） */
  records?: DoTChatDraft[]
  /** 文本声明的笔数（「做了3笔」），未声明为 null */
  declaredCount?: number | null
  /** 单次批量上限（默认 10） */
  limit?: number
  missing: DoTChatMissing | null
  candidates: DoTChatCandidate[]
}

/** /do-t/chat/preview 返回（与后端 previewRecord 对齐；feasible=false 时给 reason） */
export interface DoTChatPreviewResult {
  feasible: boolean
  code?: number
  reason?: string
  errors?: string[]
  stockCode?: string
  stockName?: string
  securityType?: DoTSecurityType
  direction?: DoTDirection
  openPrice?: number
  openQty?: number
  /** 登记日期：接受 YYYY-MM-DD（后端归一到当天 00:00:00） */
  openTime?: string
  targetMode?: DoTTargetMode
  targetRate?: number | null
  targetAmount?: number
  openAmount?: number
  openFee?: { commission: number; stamp: number; transfer: number; other: number; total: number }
  breakevenClosePrice?: number
  targetClosePrice?: number
  holdingQty?: number
  sellableQty?: number
}

/** 批量预览的单行结果（index 从 1 开始，与卡片行号一致） */
export interface DoTChatBatchPreviewItem extends DoTChatPreviewResult {
  index: number
}

/** /do-t/chat/preview（批量形态，records 数组）返回 */
export interface DoTChatBatchPreviewResult {
  /** 全部行可行且笔数不超上限才为 true（任一行不可行即禁止确认） */
  feasible: boolean
  code?: number
  reason?: string
  items: DoTChatBatchPreviewItem[]
  summary?: {
    count: number
    feasibleCount: number
    totalQty: number
    totalAmount: number
    totalFee: number
  }
}

/** /do-t/records/batch 返回（整批一个事务，逐笔独立幂等键） */
export interface DoTChatBatchCreateResult {
  /** 整批全部已存在（未新增任何记录） */
  duplicated: boolean
  /** 本次新建笔数 */
  created: number
  total: number
  items: Array<{ index: number; duplicated: boolean; detail: DoTRecordDetail }>
}

/** 卖出做T提示中的单笔未覆盖卖出 */
export interface DoTSellHintSell {
  recordId: number
  tradeTime: string
  price: number
  qty: number
}

/** /do-t/sell-hint 返回：当日卖出但尚未登记反T首腿的提示（null 表示无需提示） */
export interface DoTSellHint {
  stockCode: string
  stockName: string
  tradeDate: string
  /** 数据来源：OPERATION=操作记录卖出；SNAPSHOT=持股快照数量差（卖出价为估算，可在弹窗修改） */
  source: 'OPERATION' | 'SNAPSHOT'
  sells: DoTSellHintSell[]
  totalSellQty: number
  registeredQty: number
  uncoveredQty: number
  avgPrice: number
  firstSellTime: string | null
  holdingQty: number
  frozenQty: number
  sellableQty: number
  suggestedQty: number
  eligible: boolean
  reason?: string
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

/** 监听档位：1天 / 1周 / 1个月（到期统一收敛到交易日收盘） */
export type DoTMonitorDuration = 'DAY' | 'WEEK' | 'MONTH'

/** 监听状态：只两态（主动不看=移除） */
export type DoTWatchStatus = 'ACTIVE' | 'EXPIRED'

/** 监听名单项（后端瘦投影） */
export interface DoTWatchItem {
  id: number
  stockCode: string
  stockName: string
  note: string | null
  /** 目标买入价（可选，P0 仅展示，不触发提醒） */
  targetPrice: number | null
  monitorDuration: DoTMonitorDuration
  /** 监听起始时刻 YYYY-MM-DD HH:mm:ss */
  monitorStartAt: string
  /** 监听到期时刻 YYYY-MM-DD HH:mm:ss */
  monitorEndAt: string
  /** 剩余时间文案（已过期时为「已过期」，由后端统一算） */
  remainingText: string
  status: DoTWatchStatus
  /** 今日是否已有做T 记录（自然日口径，非交易日恒为 false） */
  hasTodayRecord: boolean
  /** 是否在当前持仓（用于「非持仓」标签） */
  inHolding: boolean
  /** 是否存在未完成做T 记录：true 归「日内做T」页，false 归「关注股票」页 */
  hasActiveRecord: boolean
  /* ---------- 实时行情（仅 withQuote=1 时回填，与做T列表同源） ---------- */
  currentPrice: number | null
  priceDirection: 'up' | 'down' | 'flat' | null
  changePct: number | null
  fetchIntervalSec: number | null
  divergence: 'top' | 'bottom' | null
  quoteReason: DoTQuoteReason
  quoteTime: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface DoTWatchListResult {
  list: DoTWatchItem[]
  /** 有效（ACTIVE）条数：用于 n/max，过期不占额度 */
  total: number
  /** 已过期条数（另有 m 已过期） */
  expiredCount: number
  /** 名单上限（来自 do_t_watch_max，默认 50） */
  max: number
}

/** 状态筛选（默认 active） */
export type DoTWatchStatusFilter = 'active' | 'expired' | 'all'

/** 新增监听入参（名称缺失时由后端解析；时长必填） */
export interface DoTWatchCreatePayload {
  stockCode: string
  stockName?: string
  note?: string
  targetPrice?: number | null
  monitorDuration: DoTMonitorDuration
}

/** 修改监听入参（只传需要改的字段；note/targetPrice 传 null 表示清空） */
export interface DoTWatchUpdatePayload {
  note?: string | null
  targetPrice?: number | null
}

/** 续期入参：重置 start=now、按新档位重算 end */
export interface DoTWatchRenewPayload {
  monitorDuration: DoTMonitorDuration
}

/** 新增返回（duplicated=true 表示已在名单中，未新增行） */
export interface DoTWatchCreateResult {
  duplicated: boolean
  item: DoTWatchItem
}

/* ==================== 统一列表（做T 记录 + 监听股票，/do-t/entries） ==================== */

/** 行类型：做T 记录 / 监听股票 */
export type DoTEntryType = 'RECORD' | 'WATCH'
export type DoTEntryTypeFilter = 'ALL' | DoTEntryType

/**
 * 统一状态（跨两张表映射，后端 statusLabel 与前端常量同口径）：
 *   RECORD：待回买 / 待回卖 / 已完成 / 已结束 / 已过期
 *   WATCH ：监控中 / 已过期
 */
export type DoTEntryStatus =
  | 'PENDING_BUY'
  | 'PENDING_SELL'
  | 'FILLED'
  | 'ABANDONED'
  | 'MONITORING'
  | 'EXPIRED'

/** 统一列表行（两类记录缺失的字段为 null，前端按 entryType 取用） */
export interface DoTEntry {
  entryType: DoTEntryType
  id: number
  /** RECORD 独有：记录 uuid */
  recordUuid: string | null
  /** WATCH 独有：监听行 id（与 id 相同，便于前端复用） */
  watchId: number | null
  stockCode: string
  stockName: string
  status: DoTEntryStatus
  statusLabel: string
  direction: DoTDirection | null
  openPrice: number | null
  breakevenClosePrice: number | null
  targetClosePrice: number | null
  conditionOrderStatus: DoTConditionOrderStatus | null
  monitorStartAt: string | null
  monitorEndAt: string | null
  remainingText: string | null
  monitorDuration: DoTMonitorDuration | null
  targetPrice: number | null
  note: string | null
  updatedAt: string | null
  inHolding: boolean
  hasTodayRecord: boolean
  /** 实时行情快照：监听行与当日未完成做T记录共用，未取到行情时为 null */
  currentPrice: number | null
  priceDirection: 'up' | 'down' | 'flat' | null
  /** 相对昨收的涨跌幅（百分数，如 0.35 表示 0.35%） */
  changePct: number | null
  fetchIntervalSec: number | null
  divergence: 'top' | 'bottom' | null
  /** 浮盈（元）：按现价完成剩余第二腿的预计净收益；监听行/已结束为 null */
  floatProfit: number | null
  /** 距离目标收益额还差多少（元，负数=已超过） */
  diffTarget: number | null
  /** 现价与不亏价的价差（元/股，正数=还差，负数=已越过） */
  diffBreakeven: number | null
  /** 距不亏价百分比（后端已保留 2 位；无现价为 null） */
  distBreakevenPct?: number | null
  /** 距目标价百分比（后端已保留 2 位；无现价/无目标为 null） */
  distTargetPct?: number | null
  /** 距首腿价百分比（后端已保留 2 位；无现价/无首腿为 null） */
  distOpenPct?: number | null
  /** 行情不可用原因，前端 title 说明为什么是「-」 */
  quoteReason: DoTQuoteReason
  /** 行情时间 YYYY-MM-DD HH:mm:ss */
  quoteTime: string | null
  /** 首腿登记日期（时间恒为 00:00:00；父行「无现价时退化为最后登记笔」的依据） */
  openTime?: string | null
  /** 首腿数量（父行合计与「最近一笔」标注） */
  openQty?: number | null
  /** 是否按股票聚合的父行（仅多笔 RECORD 为 true；单笔/监听不聚合） */
  isGroup?: boolean
  /** 子行笔数（单笔为 1） */
  childCount?: number
  /** 子行明细（openTime 正序；仅多笔父行返回） */
  children?: DoTEntry[]
  /** 数量合计（各子行首腿数量之和） */
  totalQty?: number
  /** 父行关键价格代表的子行 id */
  selectedChildId?: number | null
  /** 多状态摘要（如「待回买 2 · 已完成 1」） */
  statusSummary?: string | null
  /** 多方向摘要（如「反T 2 · 正T 1」） */
  directionSummary?: string | null
  /** 条件单聚合文案：已挂 / 2/3 已挂 / 未挂 */
  conditionOrderSummary?: string | null
  /** 已进入目标区的未完成子行数（父行汇总用） */
  targetReachedCount?: number
  /** 父行行情快照（与子行同股同源） */
  quote?: DoTEntryQuoteSnapshot | null
}

/** 详情弹窗使用的行情快照（由列表行/首页卡片传入，不额外请求） */
export interface DoTDetailQuote {
  currentPrice: number | null
  changePct: number | null
  priceDirection: 'up' | 'down' | 'flat' | null
  floatProfit: number | null
  reason: DoTQuoteReason
  quoteTime: string | null
}

/** 父行行情快照（后端聚合时统一给出） */
export interface DoTEntryQuoteSnapshot {
  currentPrice: number | null
  changePct: number | null
  priceDirection: 'up' | 'down' | 'flat' | null
  stale: boolean
  reason: DoTQuoteReason
  quoteTime: string | null
}

export interface DoTEntryListResult {
  list: DoTEntry[]
  total: number
  page: number
  pageSize: number
}

/** 统一列表查询（entryType/status 为统一口径；dateFrom/dateTo 对 RECORD=trade_date、WATCH=monitor_start_at） */
export interface DoTEntryQuery {
  entryType?: DoTEntryTypeFilter
  status?: DoTEntryStatus | ''
  dateFrom?: string
  dateTo?: string
  stockCode?: string
  keyword?: string
  conditionOrderStatus?: DoTConditionOrderStatus | ''
  sortField?: 'updatedAt' | 'stockCode' | 'status' | 'openPrice'
  sortOrder?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

/* ==================== 统一列表批量删除 ==================== */

export interface DoTBatchDeleteItem {
  entryType: DoTEntryType
  id: number
}

export interface DoTBatchDeleteResult {
  deleted: { records: number; watches: number }
  total: number
}

/* ==================== P1 盘中提醒（intraday_t_alerts） ==================== */

/**
 * 触发条件（与后端 DOT_ALERT_CONDITION 同口径）：
 *   ENTER_ZONE 进入建议区 / BELOW_SUGGEST 跌破建议区（反T）/ ABOVE_SUGGEST 涨破建议区（正T）
 *   LATE_DECISION 尾盘未决策 / SUITABILITY_FLIP 适配性反转（后续版本）/ KEY_PRICE_BREAK 监听价到价
 *   DIVERGENCE_TOP 顶背离 / DIVERGENCE_BOTTOM 底背离
 */
export type DoTAlertCondition =
  | 'ENTER_ZONE'
  | 'BELOW_SUGGEST'
  | 'ABOVE_SUGGEST'
  | 'LATE_DECISION'
  | 'SUITABILITY_FLIP'
  | 'KEY_PRICE_BREAK'
  | 'DIVERGENCE_TOP'
  | 'DIVERGENCE_BOTTOM'

/** 提醒级别：danger 红 / warning 橙 / info 蓝（与后端 DOT_ALERT_LEVEL 同口径） */
export type DoTAlertLevel = 'danger' | 'warning' | 'info'

/** 提醒列表项（瘦投影；主键对外暴露 uuid，防止越权枚举） */
export interface DoTAlertItem {
  /** 提醒 uuid（接口 :id 使用） */
  id: string
  recordId: number | null
  watchId: number | null
  stockCode: string
  stockName: string
  direction: DoTDirection | null
  condition: DoTAlertCondition
  level: DoTAlertLevel
  /** 触发时实时价（时间驱动的尾盘提醒为 null） */
  price: number | null
  /** 触发参照价（建议区边界 / 监听目标价） */
  targetPrice: number | null
  message: string
  /** 同键累计触发次数（唯一键冲突时累加） */
  alertCount: number
  /** 是否已投递弹窗（后端每 tick 仅最高级一条为 false 待弹） */
  delivered: boolean
  read: boolean
  mutedUntil: string | null
  triggeredAt: string
  /** 监听类提醒：该股当前是否仍有未完成做T记录（决定「前往处理」跳做T页还是关注股票页） */
  hasActiveRecord: boolean
}

/** 提醒列表查询（since 默认今日 00:00；limit 默认 50、上限 200） */
export interface DoTAlertQuery {
  since?: string
  unread?: 0 | 1
  limit?: number
}

/** 静音入参（minutes 不传走配置默认 30 分钟，范围 1~1440） */
export interface DoTAlertMutePayload {
  minutes?: number
}
