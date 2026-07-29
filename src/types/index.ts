/* ============================================
 * 股票短信管理系统 - 前端类型定义
 * 对齐后端 docs/qz-backend/API文档.md v1.1
 * ============================================ */

// ---------- 统一响应 ----------
export interface ApiResponse<T> {
  code: number
  data: T
  message: string
}

/** 分页数据包装（后端分页放在 data.list 中） */
export interface PaginatedData<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

export type PaginatedResponse<T> = ApiResponse<PaginatedData<T>>

// ---------- 认证 ----------
export interface User {
  id: number
  uuid: string
  username: string
  displayName: string
  role: string
  lastLoginAt: string | null
}

export interface LoginDto {
  username: string
  password: string
}

/** 登录响应：单 token（非 access+refresh 双 token） */
export interface LoginResult {
  token: string
  user: User
}

// ---------- 持仓 ----------
export interface HoldingItem {
  stockCode: string
  stockName: string
  totalBuyQuantity: number
  totalSellQuantity: number
  holdingQuantity: number
  avgBuyPrice: number
  avgCostPrice: number
  totalCost: number
  latestPrice: number
  marketValue: number
  unrealizedPnl: number
  pnlRatio: number
  updatedAt: string
  /** 警戒线（从 stop_loss_configs 扩展） */
  warningLine?: number
  /** 撤离线（从 stop_loss_configs 扩展） */
  withdrawalLine?: number
  /** 持股状态（持有/试探/稳定/紧急/撤离） */
  holdingStatus?: string
  /** 危险等级 */
  dangerLevel?: 'safe' | 'warning' | 'danger'
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 当前跌落(%) */
  currentDrawdown?: number
}

// ---------- 交易 ----------
export interface TradeItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  direction: 'BUY' | 'SELL'
  quantity: number
  price: number
  amount: number
  tradeDate: string
  note?: string
  sourceSmsId?: number
  createdAt: string
}

export interface TradeDto {
  stockCode: string
  direction: 'BUY' | 'SELL'
  quantity: number
  price: number
  tradeDate: string
  note?: string
}

// ---------- 计划管理 ----------
export type WeeklyPlanAction = 'BUY' | 'SELL' | 'WATCH'
export type WeeklyPlanStatus = 'PENDING' | 'EXECUTED' | 'CANCELLED' | 'SKIPPED' | 'REVIEWED'

/** 计划模板 */
export interface PlanTemplate {
  id: number
  uuid: string
  /** 模板类型标识（如 BUY_STOCK/SELL_STOCK/POSITION_CTRL） */
  type: string
  /** 模板名称（如 买入股票） */
  name: string
  /** 默认操作方向 */
  action: WeeklyPlanAction
  /** 默认优先级 */
  priority: 1 | 2 | 3
  /** 默认颜色 */
  color: string
  /** 默认计划内容模板 */
  content?: string
  /** 默认备注模板 */
  note?: string
  /** 排序号 */
  sort: number
  /** 是否启用 */
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface WeeklyPlan {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  action: WeeklyPlanAction
  targetPrice?: number
  planYear?: number
  planMonth?: number
  planDate?: string
  weekYear?: number
  weekNumber?: number
  weekStartDate?: string
  weekEndDate?: string
  note?: string
  priority?: 1 | 2 | 3
  content?: string
  color?: string
  status: WeeklyPlanStatus
  source?: string
  /** 模板类型标识 */
  planType?: string
  /** 多天计划组ID（UUID），单日计划为 null */
  groupId?: string | null
  /** 多天计划结束日期（含），单日计划为 null */
  planEndDate?: string | null
  executedTradeId?: number
  executedAt?: string
  targetReached?: boolean
  /** 完成度(0-100)，未达到目标时必填 */
  completionRate?: number
  actualPrice?: number
  reviewNote?: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

export interface WeeklyPlanDto {
  /** 股票代码（多天计划/无具体股票计划可空） */
  stockCode?: string
  /** 股票名称（多天计划/无具体股票计划可空） */
  stockName?: string
  action: WeeklyPlanAction
  targetPrice?: number
  planYear?: number
  planMonth?: number
  planDate?: string
  /** 多天计划结束日期（含），与 planDate 同时传表示日期范围 */
  planEndDate?: string
  weekYear?: number
  weekNumber?: number
  note?: string
  priority?: 1 | 2 | 3
  content?: string
  color?: string
  /** 模板类型标识 */
  planType?: string
  /** 组ID（编辑组计划时传入，新建多天计划由后端自动生成） */
  groupId?: string
  /** 计划状态 */
  status?: string
}

/** 批量删除计划请求 */
export interface DeletePlanBatchDto {
  /** 按 groupId 批量删除 */
  groupId?: string
  /** 按 id 列表批量删除 */
  ids?: number[]
}

/** 批量删除计划响应 */
export interface DeletePlanBatchResult {
  count: number
  ids: number[]
}

export interface ReviewPlanDto {
  targetReached: boolean
  /** 完成度(0-100)，未达到目标时必填 */
  completionRate?: number
  actualPrice?: number
  reviewNote?: string
}

// ---------- 仪表盘 ----------
export interface DashboardSummary {
  holdingCount: number
  todayTradeCount: number
  recentTrades: TradeItem[]
  holdings: HoldingItem[]
}

// ---------- 持仓快照 ----------
/** 历史快照记录 */
export interface HoldingSnapshot {
  snapshotDate: string
  quantity: number
  costPrice: number
  latestPrice: number
  marketValue: number
  totalCost: number
  unrealizedPnl: number
  pnlRatio: number
  /** 当前跌落(%)，由后端 ...r spread 返回 */
  currentDrawdown?: number
  /** DK状态（D/K），由后端 holding_snapshots 表 spread 返回 */
  dkStatus?: string
}

/** 上传快照响应 */
export interface UploadSnapshotResult {
  message: string
  snapshotDate: string
  batchId: string
  count: number
}

/** 上传批次 */
export interface SnapshotBatch {
  batchId: string
  snapshotDate: string
  stockCount: number
  title?: string
  reviewId?: number | null
  reviewStatus?: string | null
}

/** 止损配置（含警戒线/撤离线） */
export interface StopLossConfig {
  stockCode: string
  warningLine?: number
  withdrawalLine?: number
  holdingStatus?: string
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

/** 保存止损配置请求 */
export interface SaveStopLossDto {
  stockCode: string
  warningLine?: number
  withdrawalLine?: number
  holdingStatus?: string
}

/** 更新持股状态请求 */
export interface UpdateHoldingStatusDto {
  holdingStatus: string
}

// ---------- 评估条件模块 ----------

/** 评估条件项 */
export interface AssessmentConditionItem {
  conditionValue: string
  isMet: boolean
}

// ---------- 股票管理 ----------
/**
 * StockItem 股票管理 - 股票项
 * 备注：备注信息
 * 页签：标签/分类
 */
export interface StockItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  /** 备注 */
  note?: string
  /** 页签/标签 */
  tag?: string
  createdAt: string
  updatedAt: string
}

/** StockDto 股票创建/更新 DTO */
export interface StockDto {
  stockCode: string
  stockName: string
  note?: string
  tag?: string
}

// ---------- 股池模块 ----------
export interface StockPoolItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  quantity?: number
  costPrice?: number
  latestPrice?: number
  marketValue?: number
  unrealizedPnl?: number
  pnlRatio?: number
  highestProfit?: number
  currentDrawdown?: number
  highestPrice?: number
  warningLine?: number
  withdrawalLine?: number
  /** 警戒价格（highestPrice * (100 - warningLine) / 100） */
  warningPrice?: number
  /** 撤离价格（highestPrice * (100 - withdrawalLine) / 100） */
  withdrawalPrice?: number
  stockStatus?: string
  dangerLevel?: string
  industry?: string
  note?: string
  /** 本轮次数（持有轮次版本号，每次归零时自增） */
  version?: number
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 网格交易策略值（数据字典：grid_trading） */
  gridTrading?: string
  /** 网格交易推荐档位（系统自动计算，如 "3.2/3"） */
  gridTier?: string
  /** 交易策略值（数据字典：trading_strategy） */
  tradingStrategy?: string
  /** 股票锁定数量（与金额锁定二选一） */
  stockLock?: number
  /** 金额锁定（与股票锁定二选一） */
  amountLock?: number
  /** 欠缺备注（上传后自动生成） */
  remark?: string | null
  /** 股价趋势: 连涨/连跌/横盘/无 */
  trendType?: string
  /** 趋势持续天数 */
  trendDays?: number
  /** DK状态（D/K，用户在策略配置中设置，每日历史记录） */
  dkStatus?: string
  /** 是否盈利（highestProfit >= profit_buffer_threshold 时为 true，清零时重置为 false） */
  isProfit?: boolean
  createdAt: string
  updatedAt: string
}

/** 创建/更新股池请求 */
export interface StockPoolDto {
  stockCode: string
  stockName: string
  warningLine?: number
  withdrawalLine?: number
  stockStatus?: string
  industry?: string
  note?: string
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 网格交易策略值（数据字典：grid_trading） */
  gridTrading?: string
  /** 网格交易推荐档位（系统自动计算，如 "3.2/3"） */
  gridTier?: string
  /** 交易策略值（数据字典：trading_strategy） */
  tradingStrategy?: string
  /** 股票锁定数量（与金额锁定二选一） */
  stockLock?: number
  /** 金额锁定（与股票锁定二选一） */
  amountLock?: number
  /** DK状态（D/K，用户在策略配置中设置，每日历史记录） */
  dkStatus?: string
}

// --- 关注列表模块 ---

/** 关注列表条目 */
export interface WatchlistItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  source: string
  sourceChannel?: string
  note?: string
  status: string
  createdAt: string
  updatedAt: string
}

// ---------- 股池轮次记录 ----------
export interface StockRoundRecord {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  roundNumber: number
  reason?: string | null
  note?: string | null
  createdAt: string
  updatedAt: string
}

/** 创建/更新轮次记录请求 */
export interface SaveStockRoundRecordDto {
  roundNumber: number
  reason?: string
  note?: string
}

// ---------- 复盘管理模块 ----------
/** 复盘状态 */
export type ReviewStatus = 'PENDING' | 'PERSONAL_REVIEWED' | 'COMPLETED' | 'FAILED'

/** 复盘持股明细 */
export interface ReviewHolding {
  id?: number
  uuid?: string
  reviewId?: number
  stockCode: string
  stockName: string
  quantity?: number
  costPrice?: number
  latestPrice?: number
  marketValue?: number
  unrealizedPnl?: number
  pnlRatio?: number
  aiAnalysis?: string
  aiSuggestion?: string
  personalNote?: string
  /** 个人复盘状态：NULL-未编辑, DRAFT-草稿, COMPLETED-已完成 */
  personalReviewStatus?: string | null
  /** 股价趋势: 连涨/连跌/横盘/无（创建复盘时从快照复制） */
  trendType?: string
  /** 趋势持续天数 */
  trendDays?: number
  /** 使用档位（完成个人复盘时从 stock_pool 实时数据固化） */
  gridTier?: string
  /** 警戒价格（完成个人复盘时从 stock_pool 实时数据固化） */
  warningPrice?: number
  /** 撤离价格（完成个人复盘时从 stock_pool 实时数据固化） */
  withdrawalPrice?: number
  /** DK状态（创建复盘时从快照复制，完成个人复盘时从 stock_pool 实时数据固化） */
  dkStatus?: string
  createdAt?: string
  updatedAt?: string
}

/** 复盘记录 */
export interface ReviewRecord {
  id: number
  uuid: string
  reviewTime: string
  title: string
  content?: string
  holdingData?: any
  aiReviewResult?: any
  status: ReviewStatus
  note?: string
  /** 今天总体感受 */
  overallFeeling?: string
  /** 今日持仓百分比 */
  positionPercent?: number
  createdAt: string
  updatedAt: string
  holdings?: ReviewHolding[]
}

/** 创建复盘请求 */
export interface CreateReviewDto {
  title: string
  reviewTime?: string
  content?: string
  note?: string
  /** 今天总体感受 */
  overallFeeling?: string
  /** 今日持仓百分比 */
  positionPercent?: number
  holdingData?: any[]
}

/** 更新复盘请求 */
export interface UpdateReviewDto {
  title?: string
  reviewTime?: string
  content?: string
  note?: string
  status?: ReviewStatus
}

/** 批量保存个人复盘笔记请求 */
export interface SavePersonalReviewsDto {
  personalReviews: {
    holdingId: number
    personalNote: string
  }[]
}

/** 更新持股笔记请求 */
export interface UpdateHoldingNoteDto {
  personalNote: string
}

// ---------- 数据字典 ----------
export interface DataDict {
  id: number
  uuid: string
  dictLabel: string
  dictValue: string
  sort: number
  enabled: boolean
  description: string | null
  createdAt: string
  updatedAt: string
}

// ---------- 日历事件 ----------
/** 日历事件状态 */
export type CalendarEventStatus = 'todo' | 'done' | 'cancelled'

/** 日历事件 */
export interface CalendarEvent {
  id: number
  uuid: string
  /** 日期 YYYY-MM-DD */
  date: string
  /** 优先级 1=高 2=中 3=低 */
  priority: 1 | 2 | 3
  /** 标题 */
  title: string
  /** 事件内容 */
  content: string
  /** 状态 */
  status: CalendarEventStatus
  /** 颜色 hex */
  color: string
  /** 备注 */
  note: string
  createdAt: string
  updatedAt: string
}
