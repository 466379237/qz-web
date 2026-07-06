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
}

// ---------- 交易 ----------
export interface TradeItem {
  id: number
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

// ---------- 信号 ----------
export interface SignalItem {
  id: number
  sourceName: string
  stockCode: string
  stockName: string
  signalType: string
  status: string
  triggerPrice?: number
  createdAt: string
  expiresAt?: string
}

// ---------- 信号来源 ----------
export interface SignalSource {
  id: number
  sourceName: string
  sourcePhone: string
  keywordPattern: string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

// ---------- 短信 ----------
export type SmsParseStatus = 'PENDING' | 'PARSED' | 'FAILED'

export interface SmsRecord {
  id: number
  deviceId: string
  address: string
  body: string
  smsDate: string
  stockCode?: string
  parseStatus: SmsParseStatus
  parseResult?: any
  createdAt: string
}

// ---------- 计划管理 ----------
export type WeeklyPlanAction = 'BUY' | 'SELL' | 'WATCH'
export type WeeklyPlanStatus = 'PENDING' | 'EXECUTED' | 'CANCELLED'

export interface WeeklyPlan {
  id: number
  stockCode: string
  stockName: string
  action: WeeklyPlanAction
  targetPrice?: number
  planYear: number
  planMonth: number
  note?: string
  status: WeeklyPlanStatus
  executedTradeId?: number
  createdAt: string
  updatedAt: string
}

export interface WeeklyPlanDto {
  stockCode: string
  stockName: string
  action: WeeklyPlanAction
  targetPrice?: number
  planYear: number
  planMonth: number
  note?: string
}

// ---------- 关注列表 ----------
export type WatchlistSource = 'SIGNAL' | 'MANUAL'
export type WatchlistStatus = 'WATCHING' | 'HOLDING' | 'PAST_HOLDING'

export interface WatchlistItem {
  id: number
  stockCode: string
  stockName: string
  source: WatchlistSource
  sourceChannel?: string
  note?: string
  status: WatchlistStatus
  promotedTradeId?: number
  createdAt: string
  updatedAt: string
}

/** 频道分组（三Tab数据） */
export interface ChannelGrouped {
  holding: WatchlistItem[]
  pastHolding: WatchlistItem[]
  watching: WatchlistItem[]
}

// ---------- 仪表盘 ----------
export interface DashboardSummary {
  holdingCount: number
  todayTradeCount: number
  activeSignalCount: number
  watchlistCount: number
  recentTrades: TradeItem[]
  holdings: HoldingItem[]
}

// ---------- 关注转持有 ----------
export interface PromoteDto {
  tradeType: 'BUY' | 'SELL'
  quantity: number
  price: number
  tradeTime: string
}

export interface PromoteResult {
  tradeId: number
  watchlistId: number
  message: string
}

// ---------- 股票管理 ----------
/**
 * StockItem 股票管理 - 股票项
 * 备注：备注信息
 * 页签：标签/分类
 */
export interface StockItem {
  id: number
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

// ---------- 数据字典 ----------
export interface DataDict {
  id: number
  dictLabel: string
  dictValue: string
  sort: number
  enabled: boolean
  description: string | null
  createdAt: string
  updatedAt: string
}
