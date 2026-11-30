/**
 * 股感训练 — 前端类型
 * 与后端 src/types/training.ts 保持一致；由 src/types/index.ts 统一 re-export
 */

/** 条件单模式（pullback_sell 为新增的回落卖出，与 dip_buy 镜像） */
export type TrainingMode = 'grid' | 'tp_sl' | 'pullback_sell' | 'dip_buy' | 'rise_sell'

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

/** 网格涨跌类型：按价格差 / 按百分比 / 按日涨跌幅 */
export type TrainingGridStepType = 'price' | 'pct' | 'dayPct'

/** 网格条件单参数（与后端 TrainingGridParams 保持一致） */
export interface TrainingGridParams {
  stepType: TrainingGridStepType
  /** price 模式为“元”，pct/dayPct 模式为“%”；旧订单兜底用 */
  stepValue: number
  basePrice: number
  lower: number
  upper: number
  /** 价格一次性跨越 n 格时，是否按 n 倍增加委托量 */
  multipleOrder: boolean
  /** 股价每涨：上涨一格幅度，触发卖出（缺省回退 stepValue） */
  riseStepValue?: number
  /** 股价每跌：下跌一格幅度，触发买入（缺省回退 stepValue） */
  fallStepValue?: number
  /** 买入/卖出数量（缺省回退 qty） */
  buyQty?: number
  sellQty?: number
  /** 买入/卖出委托价方式：触发价 / 收盘价 */
  buyPriceType?: TrainingOrderPriceType
  sellPriceType?: TrainingOrderPriceType
}

/** 网格/回落卖出/反弹买入的委托价方式：触发价 / 收盘价 */
export type TrainingOrderPriceType = 'trigger' | 'close'

/** 止盈止损委托价方式：触发线 / 自定义价格 */
export type TrainingTpOrderPriceType = 'trigger' | 'custom'

/** 止盈止损参数 */
export interface TrainingTpSlParams {
  basePrice?: number
  tpMode?: 'pct' | 'price'
  tpPct?: number
  tpPrice?: number
  slMode?: 'pct' | 'price'
  slPct?: number
  slPrice?: number
  tpTrailing?: boolean
  /** 回落幅度（%）：达到止盈线后从最高价回落到该幅度卖出 */
  tpTrailingPct?: number
  orderPriceType?: TrainingTpOrderPriceType
  tpOrderPrice?: number
  slOrderPrice?: number
}

/** 回落卖出参数 */
export interface TrainingPullbackSellParams {
  monitorPrice: number
  pullbackPct: number
  priceMode?: TrainingOrderPriceType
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
  /** 有效期限起（创建交易日） */
  validFrom: string
  /** 有效期限止（按交易日折算；0 有效期时为训练结束日） */
  validTo: string
  status: TrainingOrderStatus
  statusReason: string | null
  fills: number
  lastFillDate: string | null
  armed: boolean
  /** 网格买入是否因可用资金不足暂停（暂停后卖出仍正常执行） */
  buyPaused: boolean
  /** 最近一次暂停买入的交易日 */
  buyPausedAt: string | null
  /** 暂停买入原因 */
  buyPausedReason: string | null
  /** 最近一次手动恢复买入时间 */
  buyResumedAt: string | null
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
  /** 起始日前 N 根（N 由后端 TRAINING_LEAD_BARS 决定），用于训练前走势展示与均线预热 */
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
  /** 起始日前预展示的交易日数（后端常量） */
  leadBars: number
  /** 实际命中数据源（db-cache 表示走了本地缓存兜底） */
  dataSource?: string | null
  /** 是否为缓存兜底数据 */
  stale?: boolean
  /** 兜底原因 */
  dataNote?: string | null
  /** 最后一根 K 线日期（缓存兜底时用于提示数据截至日期） */
  lastBarDate?: string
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

/** 分时单档（5 分钟K，time 为区间结束时刻） */
export interface TrainingMinutePoint {
  time: string
  open: number
  high: number
  low: number
  close: number
  /** 成交量（手） */
  volume: number
  amount: number
}

/** 盘中触价提示（后端预计算；仅示意，成交仍以收盘撮合为准） */
export interface TrainingMinuteTrigger {
  orderId: number
  mode: string
  side: 'buy' | 'sell'
  /** 触发所在档时刻 HH:mm */
  time: string
  /** 条件单触发价 */
  triggerPrice: number
  /** 触发档收盘价 */
  barPrice: number
}

/** 单日分时序列（后端 GET /training/sessions/:uuid/minutes） */
export interface TrainingMinuteSeries {
  code: string
  date: string
  granularity: '5m' | '1m'
  /** 当日开盘价（曲线基准） */
  open: number
  /** sina-5m / eastmoney-5m / synthetic */
  source: string
  /** 是否日K插值示意（前端必须标注"示意"） */
  synthetic: boolean
  points: TrainingMinutePoint[]
  /** 当日盘中触价提示（仅游标日下发） */
  triggers?: TrainingMinuteTrigger[]
}
