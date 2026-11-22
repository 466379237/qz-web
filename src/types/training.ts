/**
 * 股感训练 — 前端类型
 * 与后端 src/types/training.ts 保持一致；由 src/types/index.ts 统一 re-export
 */

/** 六种条件单模式 */
export type TrainingMode = 'grid' | 'tp_sl' | 'dip_buy' | 'rise_sell' | 'time' | 'daily_change'

/** 条件单状态机 */
export type TrainingOrderStatus =
  | 'pending'
  | 'working'
  | 'filled'
  | 'completed'
  | 'expired'
  | 'rejected'
  | 'cancelled'
  | 'terminated'

/** 训练用日K（prevClose 由后端建会话时固化） */
export interface TrainingBar {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
  prevClose: number
}

/** 会话基本信息 */
export interface TrainingSession {
  uuid: string
  stockCode: string
  stockName: string
  startDate: string
  endDate: string
  cursorDate: string
  status: 'RUNNING' | 'ENDED'
  endReason: string | null
  initialCash: number
  lossLimit: number
  cash: number
  position: number
  availablePosition: number
  reservedPosition: number
  avgCost: number
}

/** 条件单视图 */
export interface TrainingOrderView {
  id: number
  mode: TrainingMode
  side: 'buy' | 'sell' | 'both'
  qtyMode: 'fixed' | 'all'
  qty: number
  params: Record<string, any>
  fillPriceRule: string
  repeatPolicy: 'once' | 'repeat'
  maxFills: number
  sameBarPolicy: 'skip' | 'buy_first' | 'sell_first'
  reservedQty: number
  validDays: number
  remainingDays: number
  status: TrainingOrderStatus
  statusReason: string | null
  fills: number
  lastFillDate: string | null
  armed: boolean
  anchorPrice: number
  tpPrice: number
  slPrice: number
  targetPrice: number
  createdDate: string
  createdAt: string
}

/** 成交记录 */
export interface TrainingTradeView {
  id: number
  tradeDate: string
  side: 'buy' | 'sell'
  price: number
  qty: number
  fee: number
  realizedPnl: number
  source: string
  orderId: number | null
}

/** 每日快照 */
export interface TrainingSnapshotView {
  tradeDate: string
  cash: number
  position: number
  availablePosition: number
  reservedPosition: number
  marketValue: number
  equity: number
  drawdown: number
}

/** 统计口径 */
export interface TrainingStats {
  equity: number
  marketValue: number
  cum: number
  retPct: number
  winRate: number | null
  win: number
  lose: number
  flat: number
  realizedPnl: number
  maxDrawdown: number
  fills: number
}

/** 会话完整视图（所有会话类接口统一返回） */
export interface TrainingSessionView {
  session: TrainingSession
  /** 已揭晓区间（起始日 → 游标日） */
  bars: TrainingBar[]
  /** 起始日前 8 根，仅用于算 MA8 */
  leadBars: TrainingBar[]
  snapshots: TrainingSnapshotView[]
  orders: TrainingOrderView[]
  trades: TrainingTradeView[]
  stats: TrainingStats
  progress: { index: number; total: number }
}

/** 历史训练列表项 */
export interface TrainingSessionSummary {
  uuid: string
  stockCode: string
  stockName: string
  startDate: string
  endDate: string
  cursorDate: string
  status: 'RUNNING' | 'ENDED'
  endReason: string | null
  initialCash: number
  equity: number
  retPct: number
  winRate: number | null
  createdAt: string
}

/** 开始页行情准备结果 */
export interface TrainingMarket {
  stockCode: string
  stockName: string
  availableStartDates: string[]
  lastClose: number
  totalBars: number
}

/** 创建会话入参 */
export interface CreateTrainingSessionDto {
  stockCode: string
  startDate: string
  days: number
  initialCash: number
  lossLimit: number
}

/** 创建条件单入参 */
export interface CreateTrainingOrderDto {
  mode: TrainingMode
  side?: 'buy' | 'sell'
  qty: number
  qtyMode?: 'fixed' | 'all'
  validDays?: number
  sameBarPolicy?: 'skip' | 'buy_first' | 'sell_first'
  repeatPolicy?: 'once' | 'repeat'
  maxFills?: number
  params?: Record<string, any>
}
