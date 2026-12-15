/* ============================================
 * 个人复盘 - 前端类型定义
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
export type UserRole = 'SUPER_ADMIN' | 'ADMIN'

export interface User {
  id: number
  uuid?: string
  username: string
  displayName: string
  role: UserRole | string
  /**
   * 能力位（后端按用户名白名单计算，登录 / profile 时下发）
   * 例：['base', 'analytics:view']
   * 前端只认这个数组，不要硬编码用户名或角色判断隐藏页权限。
   */
  permissions?: string[]
  lastLoginAt: string | null
  createdAt?: string
  updatedAt?: string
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

/** 创建用户 */
export interface CreateUserDto {
  username: string
  password: string
  displayName: string
  role: UserRole
}

/** 更新用户 */
export interface UpdateUserDto {
  displayName?: string
  role?: UserRole
}

/** 修改自己的密码 */
export interface ChangePasswordDto {
  oldPassword: string
  newPassword: string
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
  /** 本轮累计资金持有成本 */
  roundHoldingCost?: number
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
  /** 股票标签（逗号分隔，数据字典：stock_tags，如 "长期,龙头"） */
  stockTags?: string
  /** 当前跌落(%) */
  currentDrawdown?: number
}

/** 按来源聚合的盈亏统计项（本轮 + 历史结束轮，与后端 SourceStatsItem 对齐） */
export interface SourceStatsItem {
  /** 股票来源（数据字典：stock_source） */
  stockSource: string
  /** 本轮（当前持仓）股票数量 */
  count: number
  /** 本轮未实现盈亏 */
  currentPnl: number
  /** 本轮总成本（用于计算盈亏率） */
  currentCost: number
  /** 历史已结束轮次数 */
  closedRoundCount: number
  /** 历史已结束轮次累计盈亏 */
  closedPnl: number
  /** 累计盈亏 = currentPnl + closedPnl */
  totalPnl: number
  /** 累计盈亏率（基于本轮总成本） */
  totalPnlRatio: number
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

// ---------- 交易轮次（历史记录模块） ----------
/** 交易轮次 */
export interface TradingRound {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 轮次序号（同一股票递增） */
  roundNumber: number
  /** 轮次状态：ACTIVE-进行中 CLOSED-已结束 */
  status: 'ACTIVE' | 'CLOSED'
  /** 开仓时间 */
  openDate: string
  /** 平仓时间 */
  closeDate?: string
  /** 本轮次总盈亏 */
  totalProfit?: number
  /** 归因战法 ID（绩效统计按此归因；null=未归因） */
  strategyId?: number | null
  createdAt: string
  updatedAt: string
}

/** 轮次期间某次复盘中的持股明细 */
export interface RoundReviewHolding {
  /** 复盘时间 */
  reviewTime: string
  /** 复盘标题 */
  reviewTitle: string
  /** 持仓数量 */
  quantity: number | null
  /** 成本价 */
  costPrice: number | null
  /** 现价 */
  latestPrice: number | null
  /** 市值 */
  marketValue: number | null
  /** 盈亏 */
  unrealizedPnl: number | null
  /** 盈亏率 */
  pnlRatio: number | null
  /** 个人复盘笔记 */
  personalNote: string | null
  /** AI复盘分析 */
  aiAnalysis: string | null
  /** AI建议 */
  aiSuggestion: string | null
}

/** 轮次详情（含关联交易 + 轮次期间的复盘数据） */
export interface RoundDetail extends TradingRound {
  trades: TradeItem[]
  reviewHoldings: RoundReviewHolding[]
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
  /** 计划标题（可选，默认取股票名） */
  title?: string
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
  /** 来源定时规则 ID */
  scheduledPlanId?: number | null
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

/** 交割日信息 */
export interface DeliveryDateInfo {
  /** 交割日期 YYYY-MM-DD */
  date: string
  /** 交割日名称（如 股指期货交割日） */
  name: string
}

/** 日历总览接口返回 */
export interface CalendarOverviewData {
  /** 本月完整计划列表（status 过滤时仅为过滤结果） */
  plans: WeeklyPlan[]
  /** 本月交割日列表 */
  deliveryDates: DeliveryDateInfo[]
  /** 交割日前2天的控制仓位计划（POS_CTRL，不受状态过滤影响） */
  positionControlPlans: WeeklyPlan[]
}

export interface WeeklyPlanDto {
  /** 股票代码（多天计划/无具体股票计划可空） */
  stockCode?: string
  /** 股票名称（多天计划/无具体股票计划可空） */
  stockName?: string
  /** 计划标题（可选，默认取股票名） */
  title?: string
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

/** 备忘规则类型：季节性潜伏 / 事件驱动 / 政策驱动 / 资金面 / 风险提醒 / 其他 */
export type MemoRuleType = 'SEASONAL' | 'EVENT' | 'POLICY' | 'CAPITAL' | 'RISK' | 'OTHER'

/** 备忘动作：买入 / 关注 / 卖出 */
export type MemoAction = 'BUY' | 'WATCH' | 'SELL'

/** 备忘影响方向：利好 / 利空 / 中性 */
export type MemoImpactDirection = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL'

/** 备忘影响标的：股票或板块 */
export interface MemoTarget {
  targetType: 'STOCK' | 'SECTOR'
  /** 股票 6 位代码或板块名称 */
  targetCode: string
  /** 股票名称或板块名称 */
  targetName?: string
}

/** 备忘录（记录可能影响股票交易的事件，复盘时注入智能体统一分析） */
export interface Memo {
  id: number
  uuid: string
  stockCode?: string
  stockName?: string
  /** 规则类型；空表示普通备忘 */
  ruleType?: MemoRuleType
  /** 适用月份：1-12，逗号分隔（如 '3,9'） */
  months?: string
  /** 动作；空表示未指定 */
  action?: MemoAction
  /** 关联板块名称（兼容旧数据） */
  sectorName?: string
  /** 事件/影响生效开始日（YYYY-MM-DD） */
  eventStartDate?: string | null
  /** 事件/影响生效结束日（YYYY-MM-DD，空=长期有效） */
  eventEndDate?: string | null
  /** 影响方向 */
  impactDirection?: MemoImpactDirection | ''
  /** 影响说明 */
  impactNote?: string
  /** 影响标的（股票/板块可多选） */
  targets: MemoTarget[]
  title?: string
  content?: string | null
  priority?: number
  createdAt: string
  updatedAt: string
}

/** 新建/编辑备忘录 */
export interface MemoDto {
  title?: string
  content?: string
  priority?: 1 | 2 | 3
  stockCode?: string
  stockName?: string
  ruleType?: MemoRuleType | ''
  months?: string
  action?: MemoAction | ''
  sectorName?: string
  eventStartDate?: string | null
  eventEndDate?: string | null
  impactDirection?: MemoImpactDirection | ''
  impactNote?: string
  targets?: MemoTarget[]
}

/** 定时计划周期类型 */
export type ScheduledRecurType = 'WEEKLY' | 'MONTHLY' | 'DELIVERY' | 'WORKDAY'

/** 定时计划任务类型 */
export type ScheduledTaskType = 'PLAN' | 'HOTSPOT_REFRESH' | 'AI_ANALYSIS' | 'WEEKLY_ANALYSIS' | 'MONTHLY_ANALYSIS'

/** 定时计划当日执行状态 */
export type ScheduledRunStatus = 'PENDING' | 'DONE'

/** 定时计划规则 */
export interface ScheduledPlan {
  id: number
  uuid: string
  userId: number
  name: string
  enabled: boolean
  taskType?: ScheduledTaskType
  recurType: ScheduledRecurType
  recurValue: string
  runTime?: string | null
  /** 交割日类型：INDEX_FUTURES / ETF_OPTIONS / A50，空=用户自建全量交割日提醒 */
  deliveryType?: string | null
  /** AI 盯盘分析规则内置提示词模板 */
  aiTemplate?: string
  /** 是否提前一个工作日提醒（仅 MONTHLY 生效） */
  remindWorkdayBefore?: boolean
  action: WeeklyPlanAction
  stockCode: string
  stockName: string
  content?: string | null
  priority: number
  color: string
  note?: string | null
  lastRunDate?: string | null
  runStatus?: ScheduledRunStatus
  statusDate?: string | null
  createdAt: string
  updatedAt: string
}

/** 创建/更新定时计划 */
export interface ScheduledPlanDto {
  name: string
  enabled?: boolean
  taskType?: ScheduledTaskType
  recurType: ScheduledRecurType
  recurValue?: string
  runTime?: string | null
  /** 交割日类型：INDEX_FUTURES / ETF_OPTIONS / A50，空=用户自建全量交割日提醒 */
  deliveryType?: string
  /** AI 盯盘分析规则内置提示词模板 */
  aiTemplate?: string
  /** 是否提前一个工作日提醒（仅 MONTHLY 生效） */
  remindWorkdayBefore?: boolean
  action?: WeeklyPlanAction
  stockCode?: string
  stockName?: string
  content?: string
  priority?: 1 | 2 | 3
  color?: string
  note?: string
}

/** 定时计划 AI 盯盘运行结果 */
export interface ScheduledAiRun {
  id: number
  uuid: string
  userId: number
  ruleId: number
  planDate: string
  runTime: string | null
  name: string
  direction: string | null
  template: string | null
  input: string | null
  /** LLM 原始返回文本 */
  result: string | null
  /** 解析后的结构化 JSON（AI 返回信封） */
  parseResult: Record<string, any> | null
  status: string
  errorMessage: string | null
  createdAt: string
  updatedAt: string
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
  /** 当天资金持有成本 */
  dailyHoldingCost?: number
  /** 本轮累计资金持有成本 */
  roundHoldingCost?: number
  unrealizedPnl: number
  pnlRatio: number
  /** 当前跌落(%)，由后端 ...r spread 返回 */
  currentDrawdown?: number
  /** DK状态（D/K），由后端 holding_snapshots 表 spread 返回 */
  dkStatus?: string
  /** BOLL指标（下轨蓄势/持续突破/下跌企稳/中轨附近/上轨整理/上涨迟滞/上轨回落/下轨下探/持续下跌），由后端 holding_snapshots 表 spread 返回 */
  bollStatus?: string
  /** SKDJ指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳），由后端 holding_snapshots 表 spread 返回 */
  skdjStatus?: string
  /** MACD指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳），由后端 holding_snapshots 表 spread 返回 */
  macdStatus?: string
}

/** 上传快照响应 */
export interface UploadSnapshotResult {
  message: string
  snapshotDate: string
  batchId: string
  count: number
  /** 标题（上传快照时可选传入） */
  title?: string
  /** 从渠道商自动匹配并回填来源的股票数量，用于前端提示 */
  channelMatchedCount?: number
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

/** 上传快照同日预检结果（一个日期只能有一个快照） */
export interface SnapshotDateCheckResult {
  exists: boolean
  batchId?: string
  snapshotDate?: string
  stockCount?: number
  title?: string
  reviewExists?: boolean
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
/** 股票代码/名称互查结果项 */
export interface StockLookupItem {
  code: string
  name: string
}

/** 股票代码/名称互查返回 */
export interface StockLookupResult {
  keyword: string
  matches: StockLookupItem[]
}

export interface StockPoolItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  /** 证券类型（STOCK/ETF/CB，数据字典：security_type） */
  securityType?: string
  quantity?: number
  costPrice?: number
  latestPrice?: number
  marketValue?: number
  unrealizedPnl?: number
  pnlRatio?: number
  highestProfit?: number
  /** 历史最大亏损（最负盈亏，用于亏损模式创新低提醒） */
  lowestProfit?: number
  currentDrawdown?: number
  highestPrice?: number
  warningLine?: number
  withdrawalLine?: number
  /** 警戒价格（highestPrice * (100 - warningLine) / 100） */
  warningPrice?: number
  /** 撤离价格（highestPrice * (100 - withdrawalLine) / 100） */
  withdrawalPrice?: number
  stockStatus?: string
  /** 市场状态：上升/下跌/震荡/超买/超卖（个人复盘弹窗确认，AI 推断辅助，空=未设置） */
  marketStatus?: string | null
  /** 已处理的 AI 市场状态建议（个人复盘弹窗确认/跳过均记录，同一建议不重复提醒；空=未处理过） */
  marketStatusAck?: string | null
  /** 股票类型（数据字典：stock_type，NORMAL普通股票/MAIN主力股票） */
  stockType?: string
  dangerLevel?: string
  /** 板块（多选，英文逗号分隔板块名；来源：东财个股所属板块/用户手填） */
  industry?: string
  note?: string
  /** 本轮次数（持有轮次版本号，每次归零时自增） */
  version?: number
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 渠道商调入价格区间（如 "10.50-12.80"） */
  channelBuyRange?: string
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange?: string
  /** 渠道商建议仓位（如 "30%"） */
  channelPosition?: string
  /** 网格交易策略值（数据字典：grid_trading） */
  gridTrading?: string
  /** 网格交易-基准价 */
  gridBasePrice?: number
  /** 网格交易-卖出数量 */
  gridSellQty?: number
  /** 网格交易-买入数量 */
  gridBuyQty?: number
  /** 网格交易-冻结数量 */
  gridFrozenQty?: number
  /** 网格交易-价格下限（网格下边界价） */
  gridPriceLowerLimit?: number
  /** 网格交易推荐档位（系统自动计算，如 "3.2/3"） */
  gridTier?: string
  /** 网格交易-冻结点列表（JSON 字符串数组，每项含 price/sellQty/buyQty/tier/createdAt） */
  gridFreezePoints?: string
  /** 交易策略值（数据字典：trading_strategy） */
  tradingStrategy?: string
  /** 股票锁定数量（与金额锁定二选一） */
  stockLock?: number
  /** 金额锁定（与股票锁定二选一） */
  amountLock?: number
  /** 止盈止损（数据字典：stop_profit_loss，ON=开启/OFF=关闭） */
  stopProfitLoss?: string
  /** 止盈止损-止盈价 */
  takeProfitPrice?: number
  /** 止盈止损-是否回落卖出（数据字典：yes_no，YES/NO） */
  isPullbackSell?: string
  /** 止盈止损-回落卖出百分比(%) */
  pullbackSellPercent?: number
  /** 止盈止损-止损价 */
  stopLossPrice?: number
  /** 止盈止损-委托数量 */
  orderQuantity?: number
  /** 止盈止损-止损价来源（WARNING/WITHDRAWAL/MA8/CUSTOM） */
  stopLossSource?: string
  /** 回落卖出-顶点价 */
  pullbackSellPeak?: number
  /** 回落卖出-累计回落百分比 */
  pullbackSellCumulative?: number
  /** 反弹买入-低点价 */
  bounceBuyLow?: number
  /** 反弹买入-累计反弹百分比 */
  bounceBuyCumulative?: number
  /** 本轮累计资金持有成本 */
  roundHoldingCost?: number
  /** 欠缺备注（上传后自动生成） */
  remark?: string | null
  /** 股价趋势: 连涨/连跌/横盘/无 */
  trendType?: string
  /** 趋势持续天数 */
  trendDays?: number
  /** DK状态（D/K，用户在策略配置中设置，每日历史记录） */
  dkStatus?: string
  /** BOLL指标（下轨蓄势/持续突破/下跌企稳/中轨附近/上轨整理/上涨迟滞/上轨回落/下轨下探/持续下跌，用户在股票指标中设置，每日历史记录） */
  bollStatus?: string
  /** SKDJ指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳，用户在股票指标中设置，每日历史记录） */
  skdjStatus?: string
  /** MACD指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳，用户在股票指标中设置，每日历史记录） */
  macdStatus?: string
  /** 是否盈利（highestProfit >= profit_buffer_threshold 时为 true，清零时重置为 false） */
  isProfit?: boolean
  createdAt: string
  updatedAt: string
}

/** 创建/更新股池请求 */
export interface StockPoolDto {
  stockCode: string
  stockName: string
  /** 证券类型（STOCK/ETF/CB，数据字典：security_type） */
  securityType?: string
  warningLine?: number
  withdrawalLine?: number
  stockStatus?: string
  /** 市场状态：上升/下跌/震荡/超买/超卖（个人复盘弹窗确认后更新） */
  marketStatus?: string
  /** 已处理的 AI 市场状态建议（确认/跳过均记录，同一建议不重复提醒） */
  marketStatusAck?: string
  /** 股票类型（数据字典：stock_type，NORMAL普通股票/MAIN主力股票） */
  stockType?: string
  industry?: string
  note?: string
  /** 股票来源（数据字典：stock_source） */
  stockSource?: string
  /** 渠道商调入价格区间（如 "10.50-12.80"） */
  channelBuyRange?: string
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange?: string
  /** 渠道商建议仓位（如 "30%"） */
  channelPosition?: string
  /** 网格交易策略值（数据字典：grid_trading） */
  gridTrading?: string
  /** 网格交易-基准价 */
  gridBasePrice?: number
  /** 网格交易-卖出数量 */
  gridSellQty?: number
  /** 网格交易-买入数量 */
  gridBuyQty?: number
  /** 网格交易-冻结数量 */
  gridFrozenQty?: number
  /** 网格交易-价格下限（网格下边界价） */
  gridPriceLowerLimit?: number
  /** 网格交易推荐档位（系统自动计算，如 "3.2/3"） */
  gridTier?: string
  /** 网格交易-冻结点列表（JSON 字符串数组，每项含 price/sellQty/buyQty/tier/createdAt） */
  gridFreezePoints?: string
  /** 交易策略值（数据字典：trading_strategy） */
  tradingStrategy?: string
  /** 股票锁定数量（与金额锁定二选一） */
  stockLock?: number
  /** 金额锁定（与股票锁定二选一） */
  amountLock?: number
  /** 止盈止损（数据字典：stop_profit_loss，ON=开启/OFF=关闭） */
  stopProfitLoss?: string
  /** 止盈止损-止盈价 */
  takeProfitPrice?: number
  /** 止盈止损-是否回落卖出（数据字典：yes_no，YES/NO） */
  isPullbackSell?: string
  /** 止盈止损-回落卖出百分比(%) */
  pullbackSellPercent?: number
  /** 止盈止损-止损价 */
  stopLossPrice?: number
  /** 止盈止损-委托数量 */
  orderQuantity?: number
  /** 止盈止损-止损价来源（WARNING/WITHDRAWAL/MA8/CUSTOM） */
  stopLossSource?: string
  /** 回落卖出-顶点价 */
  pullbackSellPeak?: number
  /** 回落卖出-累计回落百分比 */
  pullbackSellCumulative?: number
  /** 反弹买入-低点价 */
  bounceBuyLow?: number
  /** 反弹买入-累计反弹百分比 */
  bounceBuyCumulative?: number
  /** DK状态（D/K，用户在策略配置中设置，每日历史记录） */
  dkStatus?: string
  /** BOLL指标（下轨蓄势/持续突破/下跌企稳/中轨附近/上轨整理/上涨迟滞/上轨回落/下轨下探/持续下跌，用户在股票指标中设置，每日历史记录） */
  bollStatus?: string
  /** SKDJ指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳，用户在股票指标中设置，每日历史记录） */
  skdjStatus?: string
  /** MACD指标（金叉/趋势向上/死叉/趋势向下/上涨迟滞/下跌企稳，用户在股票指标中设置，每日历史记录） */
  macdStatus?: string
}

// --- 关注列表模块 ---

/** 关注股用户可见分类（4 类，来源/标识不再作为并列状态） */
export type WatchlistCategory = 'WATCHING' | 'HOLDING' | 'EXITED' | 'STOP_LOSS_BREAK'

/** 关注列表条目 */
export interface WatchlistItem {
  id: number
  uuid: string
  stockCode: string
  stockName: string
  source: string
  sourceChannel?: string
  note?: string
  /** DK 状态（D/K） */
  dkStatus?: string | null
  /** BOLL 指标 */
  bollStatus?: string | null
  /** AI 结论摘要 */
  aiSummary?: string | null
  /** AI 原始回复 */
  aiRaw?: string | null
  /** 测评时间 */
  evaluatedAt?: string | null
  status: string
  /** 用户可见主分类：EXITED > HOLDING > STOP_LOSS_BREAK > WATCHING（后端派生） */
  category?: WatchlistCategory
  /** 关注股累计积分（随每日复盘购入检查人工决策增减） */
  watchScore?: number | null
  /** 关注标识：STOP_LOSS_BREAK=止损破位（复盘创建时自动打标） */
  watchTag?: string | null
  /** 该股「符合」的评估条件（关注/持有原因）：value 为字典值、label 为字典标签 */
  assessmentMet?: Array<{ value: string; label: string }>
  /* ---------- 实时行情（仅 GET /watchlist?withQuote=1 时返回，与做T列表同源） ---------- */
  currentPrice?: number | null
  priceDirection?: 'up' | 'down' | 'flat' | null
  changePct?: number | null
  fetchIntervalSec?: number | null
  divergence?: 'top' | 'bottom' | null
  quoteReason?: string | null
  quoteTime?: string | null
  createdAt: string
  updatedAt: string
}

/** 止损破位关注股单只 38 战法复盘结果 */
export interface StopLossWatchItem {
  watchlistId: number
  stockCode: string
  stockName: string
  latestPrice: number | null
  ma3: number | null
  ma8: number | null
  diffPct: number | null
  prevDiffPct: number | null
  diffChange: '放大' | '缩小' | '持平' | null
  cross: string | null
  state: string | null
  trendUp: boolean
  reason: string
}

/** 止损破位关注股 38 战法复盘整体结果 */
export interface StopLossWatchAnalysis {
  items: StopLossWatchItem[]
  trendUpCount: number
  updatedAt: string
}

/** 通用实时行情快照（关注股票页关注/监听行共用，与做T列表同源） */
export interface StockQuoteSnapshot {
  currentPrice?: number | null
  priceDirection?: 'up' | 'down' | 'flat' | null
  changePct?: number | null
  divergence?: 'top' | 'bottom' | null
  quoteReason?: string | null
  quoteTime?: string | null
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
  /** BOLL指标（创建复盘时从快照复制，完成个人复盘时从 stock_pool 实时数据固化） */
  bollStatus?: string
  /** SKDJ指标（创建复盘时从快照复制，完成个人复盘时从 stock_pool 实时数据固化） */
  skdjStatus?: string
  /** MACD指标（创建复盘时从快照复制，完成个人复盘时从 stock_pool 实时数据固化） */
  macdStatus?: string
  createdAt?: string
  updatedAt?: string
  /** 渠道商股票已被取消（环节1 确认后检测：来源已自动调整为「不再持有」；客户端会话级标注，非服务端字段） */
  channelCancelled?: boolean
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
  /** 关注股购入检查（AI + 人工确认） */
  watchlistPurchaseCheck?: WatchlistPurchaseCheck | null
  /** 渠道商持仓检查（AI + 人工确认） */
  channelHoldingCheck?: ChannelHoldingCheck | null
  /** 主动ETF分析结果（个人复盘第5环节） */
  activeEtfCheck?: ActiveEtfCheck | null
  /** 创建接口返回：清零股票仍有启动中条件交易的清理提醒文案（仅创建接口返回） */
  conditionOrderReminders?: string[]
  /** 创建时 AI 复盘的结果标记：running-后台执行中 success-成功 failed-失败（仅创建接口返回） */
  aiStatus?: 'running' | 'success' | 'failed'
  status: ReviewStatus
  note?: string
  /** 今天总体感受 */
  overallFeeling?: string
  /** 今日持仓百分比 */
  positionPercent?: number
  /** AI 复盘实际使用的 智能体（后端聚合：优先快照，无快照则回退当前默认模式） */
  usedAiMode?: { id: number; modeName: string } | null
  /** AI 复盘按证券类型实际使用的 智能体快照（股票/ETF/可转债各一条，供列表展示三模式分流） */
  usedAiModes?: Array<{ type: 'STOCK' | 'ETF' | 'CB'; id: number; modeName: string }>
  createdAt: string
  updatedAt: string
  holdings?: ReviewHolding[]
}

/** 关注股购入检查建议枚举 */
export type WatchlistPurchaseSuggest = '建议购入' | '观望' | '不购入'

/** 关注股购入检查状态 */
export type WatchlistPurchaseCheckStatus = 'PENDING' | 'AI_RUNNING' | 'AI_DONE' | 'CONFIRMED'

/** AI 单项失败的机器可读分类（后端 aiOutcome.category） */
export type AiOutcomeCategory = 'DATA_FETCH' | 'LLM_CALL' | 'QUOTA_BLOCKED' | 'INVALID_DEFINITION'

/**
 * 单只标的的 AI 执行结局
 * - 老数据没有该字段，渲染层必须保持「未分析/原有建议」的旧行为，不能推断成失败
 * - SUCCESS 与 FAILED 互斥，FAILED 才带 category/errorCode/message
 */
export type AiOutcome =
  | { status: 'SUCCESS' }
  | {
      status: 'FAILED'
      category: AiOutcomeCategory
      errorCode?: string | null
      message?: string | null
    }

/** 关注股购入检查单条 */
export interface WatchlistPurchaseCheckItem {
  watchlistId: number
  stockCode: string
  stockName: string
  dkStatus?: string | null
  bollStatus?: string | null
  price?: number | null
  changePct?: number | null
  dataDate?: string | null
  aiSuggest?: WatchlistPurchaseSuggest | '' | null
  aiReason?: string | null
  aiAssessment?: Record<string, any> | null
  /** 结构化执行结局（老记录为 undefined；仅在失败时改变展示语义） */
  aiOutcome?: AiOutcome | null
  manualDecision?: WatchlistPurchaseSuggest | '' | null
  manualNote?: string | null
  /** 关注股当前累计积分 */
  watchScore?: number | null
  /** 当日换手率(%) */
  turnoverRate?: number | null
  /** 近 20 个交易日均换手率(%) */
  turnoverMa20?: number | null
  /** 所属板块 */
  sectorNames?: string[]
  /** 命中的近期热门板块 */
  hotSectors?: string[]
  /** 是否趋势命中（true=进入本轮 AI 候选） */
  trendFlag?: boolean
  /** 趋势命中原因 */
  trendReasons?: string[]
}

/** 关注股购入检查的致命错误（不可逐股跳过，前端需在聊天窗弹框说明） */
export interface WatchlistPurchaseAiFatalError {
  category: 'LLM_CALL' | 'QUOTA_BLOCKED' | 'INVALID_DEFINITION'
  errorCode?: string | null
  message: string
  /** 发生时间（ISO）；前端据此做一次性弹框去重 */
  occurredAt: string
}

/** 关注股购入检查整体 */
export interface WatchlistPurchaseCheck {
  status: WatchlistPurchaseCheckStatus
  updatedAt: string
  items: WatchlistPurchaseCheckItem[]
  /** 本轮 AI 的致命错误；下一轮成功执行时后端清空 */
  aiFatalError?: WatchlistPurchaseAiFatalError | null
  /** 已累计过积分标志（后端幂等防重，前端仅透出） */
  scoreApplied?: boolean
  /** 已逐项计分的关注股 ID（后端重试时只给未计分项补分） */
  scoredWatchlistIds?: number[]
  /** 本次确认后达标被自动退出的关注股（仅确认响应返回） */
  exitedStocks?: Array<{ stockCode: string; stockName: string; score: number }>
  /** 今日清零提醒（由后端 cleared_holdings_history 动态生成，仅当天有效；次日自动消失为空数组）
   *  用于在「关注股票购入检查」面板顶部以绿色横幅告知用户：
   *  今日清仓转入关注的股票中，条件交易（止盈止损/回落卖出等）已自动清空 */
  todayClearedReminders?: string[]
  /** 参数预刷新摘要（后端读取时动态计算，不落库）：刷新 N 只关注股、命中 M 只有趋势 */
  paramSummary?: {
    /** 参数所属交易日 */
    tradeDate: string | null
    /** 最近刷新时间（ISO） */
    refreshedAt: string | null
    /** 关注股总数 */
    totalWatch: number
    /** 本轮进入 AI 候选的趋势命中数 */
    trendCount: number
  }
}

/** 渠道商持仓检查建议枚举 */
export type ChannelHoldingSuggest = '继续持有' | '减仓' | '卖出'

/** 渠道商持仓检查状态 */
export type ChannelHoldingCheckStatus = 'PENDING' | 'AI_RUNNING' | 'AI_DONE' | 'CONFIRMED'

/** 渠道商持仓检查单条（渠道商推荐股票，AI 建议 + 人工决策） */
export interface ChannelHoldingCheckItem {
  channelId: number
  channelName: string
  stockId: number
  stockCode: string
  stockName: string
  buyRange?: string | null
  stopLossRange?: string | null
  position?: string | null
  price?: number | null
  changePct?: number | null
  dataDate?: string | null
  aiSuggest?: ChannelHoldingSuggest | '' | null
  aiReason?: string | null
  aiAssessment?: Record<string, any> | null
  /** 结构化执行结局（老记录为 undefined；仅在失败时改变展示语义） */
  aiOutcome?: AiOutcome | null
  manualDecision?: '继续持有' | '不再持有' | '' | null
  manualNote?: string | null
  /** 是否已加入关注（前端瞬时状态，仅用于 UI 展示，不落库） */
  watchRequested?: boolean
}

/** 渠道商持仓检查整体 */
export interface ChannelHoldingCheck {
  status: ChannelHoldingCheckStatus
  updatedAt: string
  items: ChannelHoldingCheckItem[]
}

/** 主动ETF检查状态 */
export type ActiveEtfCheckStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED'

/** ETF 主动/被动分类 */
export type ActiveEtfType = 'ACTIVE' | 'PASSIVE' | 'UNKNOWN'

/** 主动ETF持仓单条 */
export interface ActiveEtfHoldingItem {
  stockCode: string
  stockName: string
  /** 占基金净值比例（%） */
  weight: number
  industry?: string | null
  changeType?: string | null
  changePct?: number | null
}

/** 主动ETF新增/删除条目 */
export interface ActiveEtfChangeItem {
  stockCode: string
  stockName: string
  weight: number
  industry?: string | null
}

/** 单只主动ETF的采集结果 */
export interface ActiveEtfItem {
  etfCode: string
  etfName: string
  fundType: string
  indexCode?: string | null
  reportDate: string
  holdingCount: number
  totalWeight: number
  source: 'f10' | 'mobile-top10'
  /** 首次采集无上一期基线 */
  baseline: boolean
  ok: boolean
  error?: string
  holdings: ActiveEtfHoldingItem[]
  added: ActiveEtfChangeItem[]
  removed: ActiveEtfChangeItem[]
  keptCount: number
}

/** 跨 ETF 关联标的去重 */
export interface ActiveEtfStockAggregate {
  stockCode: string
  stockName: string
  industry?: string | null
  etfCount: number
  etfCodes: string[]
  totalWeight: number
  changeType: 'ADDED' | 'REMOVED' | 'KEPT'
}

/** 行业分布聚合 */
export interface ActiveEtfIndustryAggregate {
  industry: string
  weight: number
  etfCount: number
}

/** 主动ETF实时行情快照（读取结果时附加，不落库） */
export interface ActiveEtfQuote {
  price: number
  prevClose: number
  /** 当日涨跌幅（%），相对昨收 */
  changePct: number
}

/** 主动ETF整体结果（review_records.active_etf_check） */
export interface ActiveEtfCheck {
  status: ActiveEtfCheckStatus
  updatedAt: string
  workflowRunId?: number
  message?: string
  progress?: { total: number; done: number; failed: number; message: string }
  summary?: {
    etfCount: number
    holdingsCount: number
    addedCount: number
    removedCount: number
    totalWeight: number
    generatedAt: string
  }
  etfs?: ActiveEtfItem[]
  stocks?: ActiveEtfStockAggregate[]
  industries?: ActiveEtfIndustryAggregate[]
  failures?: Array<{ etfCode: string; etfName: string; message: string }>
  /** 读取时附加的实时行情（code → 快照），后端不落库 */
  quotes?: Record<string, ActiveEtfQuote>
  /** 行情获取时间 */
  quotesUpdatedAt?: string
}

/** 无行情证券（新股/新债）条目：后端 4093 响应 data.missingQuotes 的元素 */
export interface MissingQuoteItem {
  stockCode: string
  stockName: string
  securityType: 'STOCK' | 'ETF' | 'CB'
  quantity: number
  latestPrice: number
  costPrice: number
}

/** 无行情证券确认数据：后端 code=4093 时返回 */
export interface MissingQuoteData {
  tradeDate: string
  missingQuotes: MissingQuoteItem[]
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
  /** 待复盘批次 ID（从批次进入复盘时携带，后端按批次限定持仓范围） */
  batchId?: string
  holdingData?: any[]
  /** 用户已确认为「新股/新债」的证券代码（无 K 线时按快照价计入） */
  newListingCodes?: string[]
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

// ---------- AI 技能 ----------
/** AI 技能记录（当前版本） */
export interface AiSkillRecord {
  id: number
  uuid: string
  /** 技能标识（如 qz-planner），创建后不可修改 */
  skillKey: string
  /** 技能名称（中文） */
  skillName: string
  /** 技能描述 */
  description: string | null
  /** 技能分类 */
  category: string
  /** 技能文件路径 */
  path: string | null
  /** 技能内容（SKILL.md 全文，AI 评估时作为数据来源） */
  content: string | null
  /** 当前版本号 */
  version: number
  /** 是否启用 */
  enabled: boolean
  createdAt: string
  updatedAt: string
}

/** AI 技能历史版本记录 */
export interface AiSkillVersionRecord {
  id: number
  uuid: string
  skillId: number
  version: number
  skillKey: string
  skillName: string
  description: string | null
  category: string
  path: string | null
  /** 变更说明（如「回滚自 v2」） */
  changeNote: string | null
  createdAt: string
}

/** 创建/更新 AI 技能请求 */
export interface SaveAiSkillDto {
  skillKey?: string
  skillName?: string
  description?: string
  category?: string
  path?: string
  /** 技能内容（SKILL.md 全文） */
  content?: string
  enabled?: boolean
  /** 变更说明（编辑保存时记录） */
  changeNote?: string
}

// ---------- AI 大模型 ----------
/** AI 大模型配置记录（apiKey 为后端脱敏后的值） */
export interface AiModelRecord {
  id: number
  uuid: string
  /** 模型名称（用户自定义，如 DeepSeek-V3） */
  modelName: string
  /** API 地址 */
  apiUrl: string
  /** API Key（脱敏：前 6 位 + 掩码） */
  apiKey: string
  /** 模型名（如 deepseek-chat） */
  model: string
  /** 请求超时（毫秒） */
  timeout: number
  /** 输入单价（元/百万tokens），null=不计成本 */
  priceInput: number | null
  /** 输出单价（元/百万tokens），null=不计成本 */
  priceOutput: number | null
  /** 备注 */
  remark: string | null
  /** 是否启用 */
  enabled: boolean
  /** 是否默认模型 */
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

/** 创建/更新 AI 大模型请求 */
export interface SaveAiModelDto {
  modelName?: string
  apiUrl?: string
  /** 编辑时留空表示不修改原 Key */
  apiKey?: string
  model?: string
  timeout?: number
  /** 输入单价（元/百万tokens），null=不计成本 */
  priceInput?: number | null
  /** 输出单价（元/百万tokens），null=不计成本 */
  priceOutput?: number | null
  remark?: string
  enabled?: boolean
}

// ---------- 智能体（大模型 + Skills 调试台） ----------
/** 绑定技能摘要（列表/详情展示用） */
export interface AiModeSkill {
  id: number
  skillName: string
  skillKey: string
}

/** 智能体记录 */
export interface AiModeRecord {
  id: number
  uuid: string
  /** 模式名称 */
  modeName: string
  /** 说明 */
  description: string | null
  /** 自定义系统提示词（可空，技能内容自动追加在后；multi_agent 时为汇总提示词） */
  systemPrompt: string | null
  /** 绑定技能 ID 列表 */
  skillIds: string | null
  /** 绑定技能详情（后端聚合返回） */
  skills: AiModeSkill[]
  /** 是否启用 */
  enabled: boolean
  /** 运行模式：single | multi_agent */
  runMode?: 'single' | 'multi_agent'
  /** 多 Agent 角色配置 JSON */
  agentConfig?: string | null
  /** 采样温度（可空，默认 0.1） */
  temperature?: number | null
  /** 输出上限 tokens（可空，默认 6000；汇总步自动 ×2） */
  maxTokens?: number | null
  createdAt: string
  updatedAt: string
}

/** 创建/更新 智能体请求 */
export interface SaveAiModeDto {
  modeName?: string
  description?: string
  systemPrompt?: string
  skillIds?: number[]
  enabled?: boolean
  runMode?: 'single' | 'multi_agent'
  agentConfig?: string | null
  /** 采样温度（可空，默认 0.1） */
  temperature?: number | null
  /** 输出上限 tokens（可空，默认 6000） */
  maxTokens?: number | null
}

/** 多 Agent 角色配置（agentConfig.roles 项） */
export interface AiAgentRole {
  key: string
  name: string
  systemPrompt: string
  /** 该角色单独使用的大模型 id（空=跟随运行所选） */
  modelId?: number | null
}

/** agentConfig 解析结构 */
export interface AiAgentConfig {
  roles: AiAgentRole[]
  /** 汇总 Agent 单独使用的大模型 id */
  synthModelId?: number | null
  /** true=汇总步保留完整输入（调试用） */
  keepInputInSynth?: boolean
}

/** 智能体调试运行请求 */
export interface RunAiModeDto {
  /** 实际调用的大模型 id */
  modelId: number
  /** 测试输入内容 */
  input: string
  /** 临时覆盖技能 ID 列表（缺省用模式绑定） */
  skillIds?: number[]
  /** 临时覆盖系统提示词（缺省用模式配置） */
  systemPrompt?: string
}

/** 智能体调试运行结果 */
export interface AiModeRunResult {
  /** 落库后的运行记录 */
  run: AiModeRunRecord
  /** 拼装后的完整请求（URL/模型/messages 全文） */
  requestLog: string
  /** LLM 原始返回文本 */
  responseLog: string
  /** 解析出的 JSON 对象（失败时为 null） */
  parseResult: Record<string, any> | null
  /** 解析状态：success|failed|none */
  parseStatus: string
}

/** 智能体运行记录（历史回看） */
export interface AiModeRunRecord {
  id: number
  uuid: string
  modeId: number
  modelId: number
  /** 模型名称（冗余） */
  modelName: string
  /** 测试输入内容 */
  inputContent: string
  /** 拼装后的完整请求 */
  requestLog: string | null
  /** LLM 原始返回文本 */
  responseLog: string | null
  /** 解析结果 JSON 字符串 */
  parseResult: string | null
  /** 解析状态：none|success|failed */
  parseStatus: string
  /** 调用状态：running|success|error|cancelled|interrupted */
  status: string
  /** 调用失败的错误信息 */
  errorMessage: string | null
  /** 调用耗时（毫秒） */
  durationMs: number | null
  /** 输入 tokens（多Agent为各步合计） */
  promptTokens?: number | null
  /** 输出 tokens（多Agent为各步合计） */
  completionTokens?: number | null
  /** 估算成本（元），模型未配单价时为 null */
  costYuan?: number | null
  createdAt: string
}

/** 异步调试运行启动结果 */
export interface AiModeRunStartResult {
  runId: number
}

/** 智能体用量统计（按模型分组） */
export interface AiModeUsageStats {
  days: number
  totalRuns: number
  models: Array<{
    modelName: string
    runs: number
    successRuns: number
    promptTokens: number
    completionTokens: number
    totalTokens: number
    /** 成本（元），该模型未配单价时为 null */
    costYuan: number | null
    avgDurationMs: number | null
  }>
}

// ---------- AI 执行监控（/ai/monitor） ----------

/** 单来源用量聚合（工作流 / 智能体共用结构） */
export interface AiMonitorUsageSummary {
  /** 执行次数 */
  runs: number
  /** 成功次数 */
  successRuns: number
  /** 输入 tokens 合计 */
  promptTokens: number
  /** 输出 tokens 合计 */
  completionTokens: number
  /** 成本合计（元），全部记录未配单价时为 null */
  costYuan: number | null
  /** 平均耗时（毫秒），无记录时为 null */
  avgDurationMs: number | null
}

/** 执行监控总览统计 */
export interface AiMonitorOverview {
  workflow: AiMonitorUsageSummary
  mode: AiMonitorUsageSummary
  total: {
    runs: number
    successRuns: number
    /** 成功率（0~1），无记录时为 null */
    successRate: number | null
    /** 输入+输出 tokens 合计 */
    totalTokens: number
    /** 两来源成本合计，均未配单价时为 null */
    costYuan: number | null
    /** 平均耗时（毫秒），无记录时为 null */
    avgDurationMs: number | null
  }
}

/** 执行监控：工作流执行列表项 */
export interface AiMonitorWorkflowRunItem {
  id: number
  workflowId: number
  workflowName: string | null
  workflowKey: string | null
  runNo: string
  triggerType: string
  bizKey: string | null
  status: string
  totalSteps: number
  llmCalls: number
  toolCalls: number
  promptTokens: number
  completionTokens: number
  costYuan: string
  durationMs: number
  errorCodeName: string | null
  errorMessage: string | null
  startedAt: string
  finishedAt: string | null
}

/** 执行监控：智能体执行列表项 */
export interface AiMonitorModeRunItem {
  id: number
  modeId: number
  modeName: string | null
  modelName: string
  inputDigest: string | null
  status: string
  parseStatus: string
  promptTokens: number | null
  completionTokens: number | null
  costYuan: string | null
  durationMs: number | null
  errorMessage: string | null
  createdAt: string
}

/** 执行监控：技能使用统计项（间接推导：绑定智能体运行次数合计） */
export interface AiMonitorSkillUsageItem {
  skillId: number
  skillKey: string
  skillName: string
  category: string
  enabled: boolean
  /** 绑定该技能的智能体数 */
  modeCount: number
  /** 使用次数 = 绑定智能体在时间范围内的运行次数合计 */
  runCount: number
  successRuns: number
  promptTokens: number
  completionTokens: number
  costYuan: number | null
  avgDurationMs: number | null
}

/** 执行监控：系统告警项 */
export interface SystemAlertItem {
  id: number
  alertType: string
  level: string
  source: string
  workflowKey: string | null
  runId: number | null
  errorCode: string | null
  message: string
  occurredAt: string
}

// ---------- 操作记录（券商成交明细存档） ----------

/** 操作记录项 */
export interface OperationRecord {
  id: number
  uuid: string
  userId: number
  importBatchId: string
  tradeDate: string
  tradeTime: string
  stockCode: string
  stockName: string
  /** 证券买入 / 证券卖出 */
  direction: string
  quantity: number
  avgPrice: string
  amount: string
  commission: string
  otherFee: string
  stampTax: string
  transferFee: string
  cashBalance: string | null
  shareBalance: number | null
  createdAt: string
}

/** 操作记录列表查询参数 */
export interface OperationRecordQuery {
  tradeDate?: string
  startDate?: string
  endDate?: string
  stockCode?: string
  direction?: string
  page?: number
  pageSize?: number
}

/** Excel 导入结果 */
export interface OperationRecordImportResult {
  imported: number
  skipped: number
  batchId: string
}

/** 操作记录混合持股来源 */
export type OpsHoldingSource = 'merged' | 'carry' | 'new'

/** 操作记录混合后的单只持股 */
export interface OpsMergedHolding {
  stockCode: string
  stockName: string
  quantity: number
  /** 券商成本价（未摊入资金持有成本） */
  brokerCostPrice: number
  source: OpsHoldingSource
}

/** 操作记录混合预检结果 */
export interface OpsMergePreviewResult {
  tradeDate: string
  prevReviewDate: string | null
  expectedTradeDate: string | null
  continuityOk: boolean
  message: string
  records: Array<{
    id: number
    tradeTime: string
    stockCode: string
    stockName: string
    direction: string
    quantity: number
    avgPrice: string
    shareBalance: number | null
  }>
  holdings: OpsMergedHolding[]
}

// --- 概念板块库 ---

/** 概念板块列表/详情项 */
export interface ConceptBoardItem {
  id: number
  uuid: string
  name: string
  /** 东财板块码，如 BK1408 */
  boardCode?: string | null
  remark?: string | null
  /** 成分股数量 */
  stockCount: number
  createdAt: string
  updatedAt: string
}

/** 概念板块成分股 */
export interface ConceptBoardStockItem {
  id: number
  uuid: string
  conceptId: number
  stockCode: string
  stockName: string
  note?: string | null
  createdAt: string
  updatedAt: string
}

/** 创建/更新概念板块 */
export interface ConceptBoardDto {
  name: string
  boardCode?: string | null
  remark?: string
}

/** 成分股写入 */
export interface ConceptBoardStockDto {
  stockCode: string
  stockName: string
  note?: string
}

// --- 投资板块 ---

/** 投资板块选择项（联查概念名称/板块码） */
export interface MonthlySectorSelectionItem {
  id: number
  uuid: string
  conceptId: number
  conceptName: string
  boardCode?: string | null
  createdAt: string
  updatedAt: string
}

/** 概念板块热度项（有效期窗口内积分，可为负；未命中为 null） */
export interface SectorHeatItem {
  conceptId: number
  name: string
  boardCode: string | null
  heat: number | null
  /** 热度对应最近打分日（有效期窗口内 MAX(trade_date)） */
  heatTradeDate: string | null
  /** 最近落库的38战法评分总分；未落库为 null */
  score: number | null
  /** 38战法各评分项明细（未落库为 null） */
  scores: SectorMa38Scores | null
  /** 评分对应交易日 */
  scoreTradeDate: string | null
}

/** 38战法各评分项 */
export interface SectorMa38Scores {
  goldenCross: number | null
  trend: number | null
  trendScope: number | null
  newHighLow: number | null
  highLow: number | null
}

/** 板块38指标 + 评分（个人复盘板块评分总览项） */
export interface SectorMa38IndicatorItem {
  conceptId: number
  name: string
  boardCode: string | null
  /** 该板块成分股数量 */
  stockCount: number
  /** 是否被当前持仓股所属（前端据此拆「当前持仓板块」/「其他板块」） */
  owned: boolean
  indicators: SectorMa38Indicators | null
  /** 数据状态：'ok'=评分成功；'no_data'=取不到K线(或K线不足)无法评分，前端归入「可手动重试」区 */
  dataStatus?: 'ok' | 'no_data'
  /** 板块K线数据来源：'mx' 妙想 / 'eastmoney' 东财板块日K / 无评分时 null */
  dataSource?: 'mx' | 'eastmoney' | null
}

/** 板块38指标明细 */
export interface SectorMa38Indicators {
  close: number | null
  ma3: number | null
  ma8: number | null
  diffPct: number | null
  prevMa3: number | null
  prevMa8: number | null
  prevDiffPct: number | null
  high20: number | null
  low20: number | null
  prevHigh20: number | null
  prevLow20: number | null
  tradeDate: string | null
  ok: boolean
  scores: SectorMa38Scores & { total: number } | null
}

/** 保存投资板块（替换式：conceptIds 为完整选择，1~5 个） */
export interface SaveMonthlySectorSelectionDto {
  conceptIds: number[]
}

/** 板块38评分落库记录（「加分项明细」弹窗列表项，含该交易日热度分值） */
export interface SectorMa38ScoreHistoryItem {
  /** 交易日 YYYY-MM-DD */
  tradeDate: string
  /** 38总分 */
  totalScore: number | null
  goldenCross: number | null
  trend: number | null
  trendScope: number | null
  newHighLow: number | null
  highLow: number | null
  closePrice: number | null
  ma3: number | null
  ma8: number | null
  diffPct: number | null
  /** 数据状态：'ok'=评分成功；'no_data'=该日无数据占位 */
  dataStatus: 'ok' | 'no_data'
  /** 数据来源：'mx' 妙想 / 'eastmoney' 东财 / 'no_data' */
  dataSource: 'mx' | 'eastmoney' | 'no_data' | null
  /** 该交易日板块热度分值（sector_heat_scores.change_pct），无记录为 null */
  heat: number | null
}

// --- 渠道商管理 ---

/** 渠道商列表/详情项 */
export interface ChannelItem {
  id: number
  uuid: string
  name: string
  enabled: boolean
  remark?: string | null
  /** 股票数量 */
  stockCount: number
  /** 当前持仓盈亏（未实现） */
  currentPnl: number
  /** 已实现盈亏（已结束交易轮次） */
  realizedPnl: number
  /** 累计盈亏 = currentPnl + realizedPnl */
  totalPnl: number
  /** 当前持仓只数 */
  holdingCount: number
  createdAt: string
  updatedAt: string
}

/** 渠道商股票 */
export interface ChannelStockItem {
  id: number
  uuid: string
  channelId: number
  stockCode: string
  stockName: string
  buyRange?: string | null
  stopLossRange?: string | null
  position?: string | null
  note?: string | null
  /** 纳入关注时间；null=未纳入 */
  syncedAt?: string | null
  createdAt: string
  updatedAt: string
}

/** 创建/更新渠道商 */
export interface ChannelDto {
  name: string
  enabled?: boolean
  remark?: string
}

/** 渠道商股票写入 */
export interface ChannelStockDto {
  stockCode: string
  stockName: string
  buyRange?: string
  stopLossRange?: string
  position?: string
  note?: string
}

/** 单条纳入关注结果 */
export interface ChannelPromoteResult {
  stockId: number
  stockCode: string
  stockName: string
  watchlistExisted: boolean
}

/** 批量纳入关注结果 */
export interface ChannelPromoteBatchResult {
  channelId: number
  succeeded: number
  skipped: number
  total: number
}

// --- 投资关注事件 ---

export type InvestmentEventLevel = 'HIGH' | 'MEDIUM' | 'LOW'
export type InvestmentEventStatus = 'FOLLOWING' | 'URGENT' | 'IGNORED' | 'DEFERRED'
export type InvestmentEventAiEvalStatus = 'PENDING' | 'AI_RUNNING' | 'AI_DONE' | 'AI_PARTIAL' | 'AI_ERROR'
/** 事件核验状态 */
export type InvestmentEventFactStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'REFUTED' | 'DISPUTED' | 'UNVERIFIABLE' | 'NOT_CHECKED'
/** 事件影响方向 */
export type InvestmentEventImpactDirection = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED' | 'UNKNOWN'
/** 事件影响强度 */
export type InvestmentEventImpactStrength = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'
export type InvestmentEventAnalysisTriggerType = 'AI' | 'MANUAL_CORRECTION'

export interface InvestmentEventEvidenceItem {
  evidenceId: string
  sourceLevel: 'A' | 'B' | 'C'
  publisher: string
  title: string
  url: string
  publishedAt: string | null
  excerpt: string
  stance: 'SUPPORT' | 'REFUTE' | 'CONTEXT'
}

export interface InvestmentEventHistoricalCase {
  historyId?: string
  title: string
  eventDate: string | null
  publishedAt: string | null
  summary: string
  similarity: number | null
  difference?: string
  sourceUrl: string | null
}

export interface InvestmentEventImpactSector {
  rawName?: string
  sectorCode: string | null
  sectorName: string
  direction: InvestmentEventImpactDirection
  strength: InvestmentEventImpactStrength
  relevance: 'DIRECT' | 'INDIRECT'
  matchSource?: 'EXACT_CODE' | 'EXACT_NAME' | 'ALIAS' | 'AI' | 'MANUAL'
  reason?: string
  confidence?: number | null
}

export interface InvestmentEventImpactStock {
  code: string
  name: string
  direction: InvestmentEventImpactDirection
  reason?: string
  confidence?: number | null
}

export interface InvestmentEventAnalysisResultV2 {
  schemaVersion: string
  summary: string
  verification: {
    status: InvestmentEventFactStatus
    confidence: number | null
    conclusion: string
    evidence: InvestmentEventEvidenceItem[]
    errorCode?: string | null
  }
  historicalCases: {
    status: 'FOUND' | 'NONE_FOUND' | 'INSUFFICIENT_DATA'
    conclusion: string
    items: InvestmentEventHistoricalCase[]
  }
  impact: {
    direction: InvestmentEventImpactDirection
    strength: InvestmentEventImpactStrength
    startDate: string | null
    endDate: string | null
    longTerm: boolean
    periodBasis: string
    transmission: string
    sectors: InvestmentEventImpactSector[]
    stocks: InvestmentEventImpactStock[]
    risks: string[]
  }
  generatedAt: string
  informationCutoffAt: string
  disclaimer: string
  meta?: Record<string, any>
}

export interface InvestmentEventAnalysisVersion {
  id: number
  eventId: number
  revisionId: number
  versionNo: number
  triggerType: InvestmentEventAnalysisTriggerType
  parentVersionId?: number | null
  workflowRunId?: number | null
  schemaVersion: string
  factStatus: InvestmentEventFactStatus
  impactDirection: InvestmentEventImpactDirection
  impactStrength: InvestmentEventImpactStrength
  impactStartDate?: string | null
  impactEndDate?: string | null
  longTerm: boolean
  informationCutoffAt?: string | null
  generatedAt: string
  status: 'SUCCESS' | 'PARTIAL'
  errorCode?: string | null
  result?: InvestmentEventAnalysisResultV2 | null
}

export interface InvestmentEventSectorSummary {
  sectorCode: string | null
  sectorName: string
  direction: InvestmentEventImpactDirection
  strength: InvestmentEventImpactStrength
  matchSource?: string
}

export interface ImpactAssessmentDto {
  impactStartDate?: string | null
  impactEndDate?: string | null
  longTerm?: boolean
  direction?: InvestmentEventImpactDirection
  strength?: InvestmentEventImpactStrength
  sectors?: Array<{
    rawName?: string
    sectorCode?: string | null
    sectorName: string
    direction?: InvestmentEventImpactDirection
    strength?: InvestmentEventImpactStrength
    relevance?: 'DIRECT' | 'INDIRECT'
    reason?: string
  }>
}

export type ReviewEventView = 'AS_OF' | 'LATEST'
export interface ReviewEventScopeSource {
  source: string
  retrospective: boolean
  tradeDate?: string | null
}
export interface ReviewEventScopeSector {
  sectorCode: string | null
  sectorName: string
  sources: ReviewEventScopeSource[]
}
export interface ReviewEventStockScope {
  stockCode: string
  stockName: string
  sectorCodes: string[]
  sectorNames: string[]
}
export interface ReviewEventMatchedSector {
  sectorCode: string | null
  sectorName: string
  matchSource: string
}
export interface ReviewEventItem {
  eventId: number
  title: string
  summary: string
  factStatus: InvestmentEventFactStatus
  impactDirection: InvestmentEventImpactDirection
  impactStrength: InvestmentEventImpactStrength
  impactStartDate: string | null
  impactEndDate: string | null
  longTerm: boolean
  analysisVersionId: number | null
  revisionId: number | null
  generatedAt: string | null
  informationCutoffAt: string | null
  sectors: InvestmentEventSectorSummary[]
  directStockCodes: string[]
  matchedSectors: ReviewEventMatchedSector[]
  reasonCode: string
  reasonLabel: string
  ruleOnly?: boolean
  degraded?: boolean
}
export interface ReviewEventContext {
  view: ReviewEventView
  reviewDate: string
  cutoffAt: string
  scopeHash: string
  scope: {
    sectors: ReviewEventScopeSector[]
    stockScopes: ReviewEventStockScope[]
  }
  included: ReviewEventItem[]
  pending: ReviewEventItem[]
  excluded: ReviewEventItem[]
  byStock: Array<{ stockCode: string; stockName: string; eventIds: number[] }>
  screening: {
    status: 'NOT_RUN' | 'DONE' | 'NO_CANDIDATES' | 'DEGRADED'
    runId: number | null
    degraded: boolean
    warning?: string | null
    truncated: boolean
    candidateTotal: number
    modelId?: number | null
    modeId?: number | null
  }
  needsScreen?: boolean
  generatedAt: string
}

/** 事件-股票关联来源：MANUAL 手动 / AI 自动 */
export type InvestmentEventStockSource = 'MANUAL' | 'AI'

/** 关注事件关联股票条目 */
export interface InvestmentEventStock {
  id: number
  eventId: number
  stockCode: string
  stockName?: string
  /** 影响方向：利好/利空/中性 */
  impact?: string
  /** 关联理由 */
  reason?: string | null
  /** 来源：MANUAL手动 / AI自动 */
  source: InvestmentEventStockSource
}

/** 创建/更新事件时提交的关联股票 */
export interface InvestmentEventStockInput {
  stockCode: string
  stockName?: string
}

/** 关注事件列表/详情 */
export interface InvestmentEvent {
  id: number
  uuid: string
  title: string
  content?: string | null
  occurredAt: string
  followedAt: string
  /** 关注到期时间（null=不限期） */
  followExpireAt?: string | null
  level: InvestmentEventLevel
  status: InvestmentEventStatus
  aiEvalStatus: InvestmentEventAiEvalStatus
  aiSuggest?: string | null
  aiRaw?: string | null
  evaluatedAt?: string | null
  note?: string | null
  currentRevisionId?: number | null
  currentAnalysisVersionId?: number | null
  factStatus?: InvestmentEventFactStatus
  impactDirection?: InvestmentEventImpactDirection
  impactStrength?: InvestmentEventImpactStrength
  impactStartDate?: string | null
  impactEndDate?: string | null
  longTerm?: boolean
  analysisStale?: boolean
  sectors?: InvestmentEventSectorSummary[]
  currentAnalysis?: InvestmentEventAnalysisVersion | null
  createdAt: string
  updatedAt: string
  /** 关联股票列表（手动 + AI 自动） */
  stocks?: InvestmentEventStock[]
}

/** 按股票代码查询关联事件（个人复盘展示用）：事件字段 + 关联方向/来源 */
export interface InvestmentEventByStockItem extends InvestmentEvent {
  /** 该股在此事件中的影响方向：利好/利空/中性 */
  impact?: string
  /** 关联来源：MANUAL手动 / AI自动 */
  linkSource?: InvestmentEventStockSource
}

/** AI 结构化评估结果（旧版 v1，兼容历史 aiRaw） */
export interface InvestmentEventAiResult {
  summary?: string
  suggest?: string
  themes?: Array<{ name: string; reason?: string }>
  affectedStocks?: Array<{
    code: string
    name: string
    impact?: string
    reason?: string
    price?: number | null
    changePct?: number | null
    dataDate?: string | null
  }>
  affectedSectors?: Array<{ name: string; reason?: string }>
}

export interface CreateInvestmentEventDto {
  title: string
  content?: string
  occurredAt: string
  level?: InvestmentEventLevel
  status?: InvestmentEventStatus
  note?: string
  /** 关注到期时间（null=不限期，选填） */
  followExpireAt?: string | null
  /** 手动关联股票（选填） */
  stockCodes?: InvestmentEventStockInput[]
}

export interface UpdateInvestmentEventDto {
  title?: string
  content?: string
  occurredAt?: string
  level?: InvestmentEventLevel
  status?: InvestmentEventStatus
  note?: string
  /** 关注到期时间（undefined=不改，null=改为不限期） */
  followExpireAt?: string | null
  /** 手动关联股票（传空数组表示清空手动关联） */
  stockCodes?: InvestmentEventStockInput[]
}

export interface InvestmentEventListResult {
  list: InvestmentEvent[]
  total: number
  page: number
  pageSize: number
}

// ---------- 首页（/home） ----------

/** 首页-持有中明细项 */
export interface HomeHoldingItem {
  stockCode: string
  stockName: string
  /** 证券类型（STOCK/ETF/CB） */
  securityType: string
  latestPrice: number
  unrealizedPnl: number
  pnlRatio: number
  /** 止损价（止盈止损设置，未设为 null） */
  stopLossPrice?: number | null
  /** 警戒价格 */
  warningPrice?: number | null
  /** 撤离价格 */
  withdrawalPrice?: number | null
  /** 危险等级（safe/warning/danger） */
  dangerLevel?: string | null
  /** 趋势类型（连涨/连跌/横盘/无） */
  trendType?: string | null
  /** 趋势持续天数 */
  trendDays?: number | null
}

/** 首页-临近止损风险项（亏损持仓中设置了止损价的股票） */
export interface HomeRiskStock {
  stockCode: string
  stockName: string
  /** 证券类型（STOCK/ETF/CB） */
  securityType: string
  latestPrice: number
  /** 止损价（>0 才会进入风险清单） */
  stopLossPrice: number
  warningPrice: number | null
  withdrawalPrice: number | null
  unrealizedPnl: number
  pnlRatio: number
  dangerLevel: string | null
  trendType: string | null
  trendDays: number | null
  /** 距止损% =（最新价 − 止损价）/ 最新价 × 100，后端已保留 2 位 */
  distanceToStopLossPct: number
}

/** 首页-来源占比明细（各来源只数） */
export interface HomeSourceCount {
  /** 股票来源（数据字典：stock_source） */
  source: string
  count: number
}

/** 首页-自选/渠道商占比（按持仓只数） */
export interface HomeSourceRatios {
  /** 自选占比 0~1（SELF_SELECT 只数 / 总只数） */
  selfSelectRatio: number
  /** 渠道商占比 0~1（非自选来源只数 / 总只数） */
  channelRatio: number
  /** 各来源只数明细 */
  sourceStats: HomeSourceCount[]
}

/** 首页-持有中汇总 */
export interface HomeHoldings {
  count: number
  totalMarketValue: number
  totalPnl: number
  totalPnlRatio: number
  list: HomeHoldingItem[]
  /** 冻结股票只数（持仓量 ≤ 冻结数量，已无多余仓位可做 T） */
  frozenCount: number
  /** 持仓股各战法方向聚合（每股多空战法名列表，来源 stock_strategy_direction 落库明细） */
  directions: HomeDirectionStock[]
}

/** 首页-持有股战法方向（看涨/看跌两模块数据源） */
export interface HomeDirectionStock {
  stockCode: string
  stockName: string
  /** 命中「看涨」的战法名列表 */
  bullishStrategies: string[]
  /** 命中「看跌」的战法名列表 */
  bearishStrategies: string[]
}

/** 首页-关注股票（WATCHING） */
export interface HomeWatchStock {
  id: number
  stockCode: string
  stockName: string
  status: string
  dkStatus?: string | null
  bollStatus?: string | null
  /** AI 结论摘要 */
  aiSummary?: string | null
  /** 测评时间 */
  evaluatedAt?: string | null
}

/** 首页聚合数据（对齐后端 /api/v1/home/overview） */
export interface HomeOverview {
  /** 本周待办计划（PENDING） */
  pendingPlans: WeeklyPlan[]
  /** 持有中汇总 */
  holdings: HomeHoldings
  /** 自选/渠道商占比 */
  sourceRatios: HomeSourceRatios
  /** 关注股票（WATCHING） */
  watchStocks: HomeWatchStock[]
  /** 临近止损风险清单（亏损且设置了止损价，按距止损升序） */
  riskStocks: HomeRiskStock[]
}

// ---------- 首页「外盘」页签（对齐后端 /api/v1/home/overseas-market） ----------

/** 外盘市场：韩国 / 日本 / 美国 / 港股 */
export type OverseasMarketKey = 'KR' | 'JP' | 'US' | 'HK'

/** 单个外盘指数行情 */
export interface OverseasMarketIndex {
  /** 东财 secid，如 100.KS11 */
  secid: string
  /** 指数代码，如 KS11 */
  code: string
  /** 指数名称 */
  name: string
  /** 最新点位；上游缺失为 null */
  point: number | null
  /** 涨跌额；上游缺失为 null */
  change: number | null
  /** 涨跌幅 %；上游缺失为 null */
  changePct: number | null
}

/** 交易时段（当地时间，HH:mm，左闭右开） */
export interface OverseasMarketSession {
  start: string
  end: string
}

/** 按市场分组的外盘行情 */
export interface OverseasMarketGroup {
  market: OverseasMarketKey
  marketName: string
  /** IANA 时区（用于计算交易状态与当地时间） */
  timezone: string
  /** 当地常规交易时段 */
  sessions: OverseasMarketSession[]
  /** 交易时段展示文案，如 09:00-11:30 / 12:30-15:30 */
  sessionText: string
  indices: OverseasMarketIndex[]
}

/** 外盘行情快照（数据由工作流 market_overseas_index_v1 获取） */
export interface OverseasMarketSnapshot {
  groups: OverseasMarketGroup[]
  /** 数据时间（本地时区 YYYY-MM-DD HH:mm:ss） */
  fetchedAt: string
  /** 实际命中的数据源 source_key */
  source: string | null
}

// ---------- AI 工作流注册表（只读，B7） ----------

/** 工作流列表项（后端瘦投影：不含 definition/config 大字段） */
export interface AiWorkflowListItem {
  id: number
  workflowKey: string
  workflowName: string
  description: string | null
  bizScene: string
  status: string
  enabled: boolean
  currentVersionId: number | null
  currentVersionNo: number | null
  nodeCount: number
  /** 未发布的草稿版本（有值表示有「待发布」改动，不影响线上执行） */
  draftVersionId: number | null
  draftVersionNo: number | null
  updatedAt: string
}

/** AI 工作流灰度/执行参数项（GET /ai-workflows/configs） */
export interface AiWorkflowConfigItem {
  key: string
  value: string
  defaultValue: string
  description: string
}

/** 工作流版本项 */
export interface AiWorkflowVersionItem {
  id: number
  versionNo: number
  status: string
  definitionHash: string | null
  remark: string | null
  publishedAt: string | null
  createdAt: string
  /** 版本节点数（节点表镜像；早期版本回退 definition.nodes 长度） */
  nodeCount: number
  /** 是否是 ai_workflows.current_version_id 指向的版本 */
  isCurrent: boolean
  /** 是否可回滚（曾发布过且不是草稿） */
  rollbackable: boolean
}

/** 工作流节点项（节点表为执行事实源，历史版本可能回退 definition.nodes） */
export interface AiWorkflowNodeItem {
  nodeKey: string
  nodeType: string
  nodeName?: string | null
  handlerKey?: string | null
  seq?: number | null
  timeoutMs?: number | null
  maxRetry?: number | null
  nextNodeKey?: string | null
  config?: Record<string, any> | null
}

/** 工作流边（来自版本 definition.edges） */
export interface AiWorkflowEdgeItem {
  from?: string
  to?: string
  [key: string]: any
}

/** 工作流详情：版本清单 + 选中版本的节点与边 */
export interface AiWorkflowDetail {
  workflow: AiWorkflowListItem
  versions: AiWorkflowVersionItem[]
  selectedVersion: { id: number; versionNo: number; status: string } | null
  /** 当前草稿版本（无草稿为 null） */
  draftVersion: { id: number; versionNo: number; status: string } | null
  nodes: AiWorkflowNodeItem[]
  edges: AiWorkflowEdgeItem[]
}

/** run 列表项（瘦投影：不含 input/output JSON） */
export interface AiWorkflowRunListItem {
  id: number
  workflowId: number
  versionId: number
  runNo: string
  triggerType: string
  triggerUserId: number | null
  bizKey: string | null
  status: string
  currentNodeKey: string | null
  totalSteps: number
  llmCalls: number
  toolCalls: number
  costYuan: string | number
  durationMs: number | null
  errorCode: number | null
  errorMessage: string | null
  fallbackUsed: boolean
  startedAt: string
  finishedAt: string | null
}

/** step trace 项（逐次尝试：同一节点重试时 attemptNo 递增） */
export interface AiWorkflowStepItem {
  id: number
  nodeKey: string
  nodeType: string
  handlerKey: string | null
  seq: number
  status: string
  attemptNo: number
  inputSummary: string | null
  outputSummary: string | null
  durationMs: number
  startedAt: string
  finishedAt: string | null
  createdAt: string
  /** 失败原因（瘦投影中已返回，展开步骤明细直接展示） */
  errorMessage?: string | null
  /** batch 容器子步骤才有值：迭代序号（从 0 递增），主链步骤为 null */
  iterationNo?: number | null
  /** batch 容器子步骤的迭代键（如 b#0），主链步骤为 null */
  iterationKey?: string | null
  /** 所属 batch 容器父步骤 id；主链/容器步骤为 null */
  parentStepId?: number | null
}

/** run 详情：主表 + trace 瘦投影 */
export interface AiWorkflowRunDetail {
  run: AiWorkflowRunListItem
  steps: AiWorkflowStepItem[]
}

/** step 详情：唯一带 input/output JSON 的接口（后端 32KB 截断） */
export interface AiWorkflowStepDetail extends AiWorkflowStepItem {
  inputJson: string | null
  outputJson: string | null
  inputJsonTruncated: boolean
  outputJsonTruncated: boolean
}

/**
 * AI 工作流审计记录（只读元数据）
 * 后端只存元数据，不含工作流定义正文与提示词正文，前端也不要试图获取。
 */
export interface AiWorkflowAuditLogItem {
  id: number
  targetType: string
  targetId: number | null
  targetKey: string | null
  action: string
  versionId: number | null
  versionNo: number | null
  fromVersionId: number | null
  fromVersionNo: number | null
  definitionHash: string | null
  operatorId: number
  operatorName: string | null
  summary: string | null
  createdAt: string
}

/** 工具注册表列表项 */
export interface AiToolListItem {
  toolKey: string
  toolName: string
  description: string | null
  toolGroup: string
  riskLevel: string
  status: string
  aiEnabled: boolean
  readOnly: boolean
  auditVisible: boolean
  ownerModule: string | null
}

/** 工具注册表详情（含 schema 大字段） */
export interface AiToolDetail extends AiToolListItem {
  capabilityBrief: string | null
  inputSchema: string | null
}

// ============================================================
// AI 工作流编辑器（E1：画布 + 草稿）
// ============================================================

/** 工作流节点类型（P0 闭集 + branch 分支 + batch 批量容器 + workflow 子工作流） */
export type AiWorkflowNodeType = 'start' | 'llm' | 'rule' | 'tool' | 'validate' | 'branch' | 'batch' | 'approval' | 'workflow' | 'end'

/** 节点失败策略（inherit = 继承全局，等价于 C-A 之前的默认行为） */
export type AiWorkflowNodeOnErrorPolicy = 'inherit' | 'fail' | 'skip' | 'continue' | 'fallback'

/** 流程级配额（全部为 null 表示继承全局 sys_configs） */
export interface AiWorkflowLimits {
  maxLlmCalls?: number | null
  maxSteps?: number | null
  maxCostYuan?: number | null
  maxConcurrency?: number | null
  batchMaxItems?: number | null
}

/** 提交给后端的定义节点 */
export interface AiWorkflowDefinitionNode {
  nodeKey: string
  nodeType: AiWorkflowNodeType
  nodeName?: string
  handlerKey?: string | null
  seq?: number
  timeoutMs?: number | null
  maxRetry?: number | null
  config?: Record<string, any> | null
  /** 画布坐标（仅 UI 布局用途，引擎忽略；无坐标时前端按链路自动排版） */
  position?: { x: number; y: number } | null

  // —— v2 契约字段（与后端同名字段对齐；缺省即老行为，当前引擎不消费） ——
  /** 本节点写入 run 级变量的名字 */
  outputs?: string[]
  /** 变量读取映射：别名 -> vars.xxx / input.xxx 路径 */
  inputs?: Record<string, string>
  /** 失败策略，默认 inherit */
  onError?: AiWorkflowNodeOnErrorPolicy
  /** 节点最大尝试次数；null 表示继承全局 */
  maxAttempts?: number | null
  /** onError=fallback 时的静态兜底输出 */
  fallbackOutput?: any
  /** 是否有业务写副作用（影子执行拦截用） */
  writeEffect?: boolean
  /** 归属的批量容器 nodeKey */
  parentBatchKey?: string | null
  /** 失败回退目标节点 key；null 表示不回退 */
  rewindTo?: string | null
  /** 最大回退次数（1~3） */
  maxRewindAttempts?: number | null
}

/** 提交给后端的定义边（顺序执行，单出边） */
export interface AiWorkflowDefinitionEdge {
  from: string
  to: string

  // —— v2 契约字段（与后端同名字段对齐；缺省即老行为） ——
  edgeKey?: string
  label?: string
  priority?: number
  conditionKey?: string | null
  /** C-B1：变量型条件的白名单参数（source / value / values），不接收表达式 */
  conditionArgs?: Record<string, any> | null
  isDefault?: boolean
}

/** 工作流定义（草稿保存的唯一载荷，只含业务语义，不含任何 URL/method） */
export interface AiWorkflowDefinition {
  nodes: AiWorkflowDefinitionNode[]
  edges: AiWorkflowDefinitionEdge[]
  /** v2 契约版本号；老定义为空 */
  schemaVersion?: number
  limits?: AiWorkflowLimits
}

/** rule handler 及其 config 白名单（后端下发，前端不复制常量） */
export interface AiWorkflowRuleHandlerMeta {
  key: string
  configKeys: string[]
  /** handler 官方说明（后端 rule.handlers.ts 注释下发，只读展示） */
  description?: string
}

/** 编辑器元数据：节点闭集、config 白名单、禁用字段、可用工具（全部以后端为准） */
export interface AiWorkflowEditorMeta {
  nodeTypes: AiWorkflowNodeType[]
  configKeys: Record<string, string[]>
  forbiddenConfigKeys: string[]
  ruleHandlers: AiWorkflowRuleHandlerMeta[]
  toolKeys: Array<{ toolKey: string; toolName: string; toolGroup: string; aiEnabled: boolean; readOnly: boolean }>
  /** llm 节点下拉可选的智能体（ai_modes，含停用项用于提示） */
  aiModes: Array<{ id: number; modeName: string; enabled: boolean; runMode: string }>
  /** llm 节点下拉可选的大模型（ai_models，含停用项用于提示） */
  aiModels: Array<{ id: number; modelName: string; model: string; enabled: boolean; isDefault: boolean }>
  /** workflow 节点下拉可选的子工作流（仅已发布且有当前版本） */
  workflowKeys: Array<{ workflowKey: string; workflowName: string; description: string | null; bizScene: string }>
  engineLimits: { maxSteps: number; maxLlmCalls: number; nodeTimeoutMs: number }
}

// ---------- RAG 个人知识库（AI 管理 - 数据库管理） ----------

/** RAG 配置视图（API Key 只返回掩码） */
export interface RagConfig {
  /** OpenAI 兼容基址（后端默认预填 MaaS 地址） */
  baseUrl: string
  /** embedding 模型名 */
  embeddingModel: string
  /** 掩码后的 Key */
  apiKeyMasked: string
  /** 是否已配置 Key */
  hasApiKey: boolean
  /** 请求超时（毫秒） */
  timeout: number
}

/** 保存 RAG 配置请求（apiKey 留空表示不修改） */
export interface SaveRagConfigDto {
  baseUrl?: string
  embeddingModel?: string
  apiKey?: string
  timeout?: number
}

/** RAG 连通性测试结果 */
export interface RagConfigTestResult {
  model: string
  dimension: number
  latencyMs: number
}

/** RAG 知识文档 */
export interface RagDocumentRecord {
  id: number
  uuid: string
  title: string
  /** TEXT=粘贴文本；FILE=上传文件 */
  sourceType: 'TEXT' | 'FILE'
  fileName: string | null
  charCount: number
  chunkCount: number
  /** READY=可检索；FAILED=向量化失败 */
  status: 'READY' | 'FAILED'
  errorMessage: string | null
  embeddingModel: string | null
  createdAt: string
}

/** RAG 文档分块 */
export interface RagChunkRecord {
  chunkIndex: number
  content: string
  charCount: number
}

/** RAG 检索命中片段 */
export interface RagSearchItem {
  documentId: number
  title: string
  chunkIndex: number
  content: string
  score: number
}

/** RAG 检索结果 */
export interface RagSearchResult {
  items: RagSearchItem[]
  total: number
  model: string
}

/* —— U2 编辑器诊断（草稿试运行 / 节点单测），字段与 qz-backend aiWorkflowDiagnostics.service 对齐 —— */

/** 诊断错误项：validate_only 把校验失败当业务结果返回，一次拿全 */
export interface AiWorkflowDiagnosticsError {
  errorCode: string
  code: number
  message: string
}

/** validate_only 的图统计与调用估算 */
export interface AiWorkflowTrialStats {
  nodeCount: number
  edgeCount: number
  llmNodeCount: number
  writeNodeCount: number
  batchNodeCount: number
  /** 预计 LLM 调用次数；null 表示无法估算 */
  estimatedLlmCalls: number | null
  estimateParts: string[]
  conservative: boolean
}

/** 本次执行实际生效的引擎上限（流程级 limits 覆盖后的结果） */
export interface AiWorkflowTrialLimits {
  maxSteps: number
  maxLlmCalls: number
  maxCostYuan: number | null
  maxBatchItems: number | null
}

/** 草稿试运行 - 只校验（不建 run、不调模型） */
export interface AiWorkflowTrialValidateResult {
  mode: 'validate_only'
  valid: boolean
  workflowId: number
  workflowKey: string
  definitionSource: 'request' | 'draft'
  draftVersionId: number
  stats: AiWorkflowTrialStats | null
  limits: AiWorkflowTrialLimits | null
  warnings: string[]
  errors: AiWorkflowDiagnosticsError[]
}

/** 草稿试运行 - 真实执行（run_scene=TRIAL，业务写强制 propose） */
export interface AiWorkflowTrialLiveResult {
  mode: 'live'
  trial: true
  workflowId: number
  workflowKey: string
  definitionSource: 'request' | 'draft'
  draftVersionId: number
  outcome: {
    runId: number
    runNo: string
    workflowId: number
    versionId: number
    status: string
    totalSteps: number
    llmCalls: number
    toolCalls: number
    promptTokens: number
    completionTokens: number
    costYuan: number
    durationMs: number
    errorCode: number | null
    errorCodeName?: string | null
    errorMessage: string | null
    output: any
    fallbackRequired: boolean
    fallbackBlocked?: 'quota_exceeded' | 'quota_preflight' | null
    cycleDetected: boolean
    partial?: boolean
    shadowBlocked?: number
    llmAttempts?: number
  }
  warnings: string[]
}

export type AiWorkflowTrialRunResult = AiWorkflowTrialValidateResult | AiWorkflowTrialLiveResult

/** 节点单测指标（validate_only 的 llm 节点全 0） */
export interface AiWorkflowNodeTestMetrics {
  llmCalls: number
  toolCalls: number
  promptTokens: number
  completionTokens: number
  costYuan: number
}

/** 节点单测结果 */
export interface AiWorkflowNodeTestResult {
  valid: boolean
  mode: 'validate_only' | 'live'
  /** 是否真的进入 handler（validate_only 的 llm 节点为 false） */
  executed: boolean
  /** validate_only 下 llm 节点被跳过 */
  llmSkipped: boolean
  output: any
  metrics: AiWorkflowNodeTestMetrics
  durationMs: number
  resolvedInputs: Record<string, any>
  warnings: string[]
  errors: AiWorkflowDiagnosticsError[]
}

/** 草稿读取结果（无草稿时 draft=null） */
export interface AiWorkflowDraftResponse {
  workflow: { id: number; workflowKey: string; status: string; currentVersionId: number | null }
  draft: (AiWorkflowDraftInfo & { definition: AiWorkflowDefinition }) | null
}

/** 草稿版本摘要 */
export interface AiWorkflowDraftInfo {
  id: number
  versionNo: number
  status: string
  definitionHash?: string | null
  remark?: string | null
}

/** 草稿保存结果 */
export interface AiWorkflowDraftSaveResult {
  workflowId: number
  workflowKey: string
  versionId: number
  versionNo: number
  status: string
  action: 'created' | 'updated'
  nodeCount: number
  edgeCount: number
  definitionHash: string
}

/** 新建工作流结果 */
export interface AiWorkflowCreateResult {
  workflowId: number
  workflowKey: string
  versionId: number
  versionNo: number
  status: string
  nodeCount: number
  edgeCount: number
  definitionHash: string
}

/** 发布结果（旧线上版本降级为 ARCHIVED；enabled 不改，发布 ≠ 打开灰度） */
export interface AiWorkflowPublishResult {
  workflowId: number
  workflowKey: string
  publishedVersionId: number
  publishedVersionNo: number
  archivedVersionId: number | null
  archivedVersionNo: number | null
  currentVersionId: number
  currentVersionNo: number
  nodeCount: number
  edgeCount: number
  enabled: boolean
}

/** 回滚结果（只改指针，versionCount 前后应相同） */
export interface AiWorkflowRollbackResult {
  workflowId: number
  workflowKey: string
  fromVersionId: number | null
  fromVersionNo: number | null
  currentVersionId: number
  currentVersionNo: number
  targetNodeCount: number
  versionCount: number
  enabled: boolean
}

// 日内做T 类型统一从 types/doT 导出，便于 `import type { DoTRecord } from '@/types'`
export * from './doT'

// 股感训练类型统一从 types/training 导出，便于 `import type { TrainingSessionView } from '@/types'`
export * from './training'

// ============================================================
// 个人复盘：买入计划 / 基数 / 违纪（P0：检测 + 登记 + 提醒）
// ============================================================

/** 买入计划状态（P0 不含行情触发态） */
export type BuyPlanConditionStatus = 'PENDING' | 'PARTIAL_FILLED' | 'FILLED' | 'CANCELLED'
/** 买入计划执行状态 */
export type BuyPlanExecutionStatus = 'NO_FILL' | 'PARTIAL' | 'FULL' | 'EXCEEDED' | 'UNMATCHED'
/** 触发类型（P0 不支持 PRICE_TOUCH：行情源无当日高低价） */
export type BuyPlanTriggerType = 'PRICE_BELOW' | 'PRICE_ABOVE'

export interface BuyPlan {
  id: number
  uuid: string
  userId: number
  stockCode: string
  stockName: string
  securityType: string
  reviewId: number | null
  planDate: string
  validFrom: string
  validUntil: string
  triggerType: BuyPlanTriggerType
  triggerPrice: string
  planQty: number
  planAmount: string | null
  conditionStatus: BuyPlanConditionStatus
  executedQty: number
  executionStatus: BuyPlanExecutionStatus
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateBuyPlanDto {
  stockCode: string
  stockName: string
  securityType?: string
  reviewId?: number | null
  reviewUuid?: string | null
  planDate?: string
  validTradingDays?: number
  triggerType?: BuyPlanTriggerType
  triggerPrice: number
  planQty: number
  note?: string | null
}

/** 基数来源 */
export type StockBaselineSource = 'FIRST_TRADE' | 'CARRY' | 'PLAN_FILL' | 'MANUAL' | 'T_RECORD'

export interface StockBaseline {
  id: number
  uuid: string
  userId: number
  stockCode: string
  stockName: string
  securityType: string
  baselineQty: number
  baselineShareBalance: number
  baselineTradeDate: string
  baselineSource: StockBaselineSource
  status: 'SET' | 'BROKEN'
  planId: number | null
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface ResetBaselineDto {
  stockCode: string
  stockName?: string
  baselineQty?: number
  baselineShareBalance?: number
  tRecordId?: number
  note?: string | null
}

/** 做T持股条目（持仓详情页做T专属模块列表） */
export interface DoTHoldingItem {
  id: number
  tradeDate: string
  direction: 'SELL_FIRST' | 'BUY_FIRST'
  openPrice: string | number
  openQty: number
  closeQty: number
  /** 未回补的做T剩余数量（正T为临时增持，反T为待回买） */
  remainingQty: number
  status: string
  note: string | null
  openTime: string
}

/** 单只股票持股数量三类口径（基数 / 做T数 / 实际持仓） */
export interface StockShareQuantity {
  stockCode: string
  stockName: string
  baseline: StockBaseline | null
  /** 实际持仓（stock_pool.quantity，快照口径） */
  holdingQty: number
  /** 正T剩余合计 */
  dotBuyQty: number
  /** 反T待回买合计 */
  dotSellQty: number
  /** 做T数净额（正T − 反T） */
  dotQty: number
  items: DoTHoldingItem[]
}

/** 做T数转基数（单条/批量） */
export interface ConvertDoTToBaselineDto {
  stockCode: string
  recordIds: number[]
  note?: string | null
}

export interface ConvertDoTToBaselineResult {
  baseline: StockBaseline
  /** 本次转换对基数的净增量（正T + / 反T −） */
  delta: number
  convertedIds: number[]
  dotQtyAfter: number
}

/** 违纪严重级别：INFO=只提醒 / WARN=违纪 */
export type DisciplineSeverity = 'INFO' | 'WARN'
/** 违纪类型 */
export type DisciplineViolationType = 'UNRECORDED_BUY' | 'UNRECORDED_T'
/** 违纪状态（P0 无聊天补录） */
export type DisciplineStatus = 'PENDING' | 'ACKNOWLEDGED' | 'DISMISSED' | 'WAIVED'

export interface DisciplineViolation {
  id: number
  uuid: string
  userId: number
  tradeDate: string
  detectedAt: string
  reviewId: number | null
  stockCode: string
  stockName: string
  violationType: DisciplineViolationType
  severity: DisciplineSeverity
  operationType: string
  operationTime: string | null
  operationDetail: string
  deltaQty: number | null
  deltaAmount: string | null
  baselineId: number | null
  importBatchId: string
  operationRecordIds: number[] | null
  occurrenceNo: number
  status: DisciplineStatus
  classification: string | null
  resolvedTRecordId: number | null
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface DisciplineSummary {
  days: number
  from: string
  total: number
  pending: number
  byType: Array<{ type: string; total: number }>
  topStocks: Array<{ stockCode: string; stockName: string; count: number }>
}

/** 检测结果 */
export interface BuyPlanDetectResult {
  skipped: boolean
  reason?: string
  tradeDate: string
  baselineCreated: number
  violations: Array<{
    stockCode: string
    violationType: string
    severity: string
    deltaQty: number | null
  }>
}
