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
export type UserRole = 'SUPER_ADMIN' | 'ADMIN'

export interface User {
  id: number
  uuid?: string
  username: string
  displayName: string
  role: UserRole | string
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
  /** BOLL指标（上区/下区/持续突破/持续下跌），由后端 holding_snapshots 表 spread 返回 */
  bollStatus?: string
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
  /** 证券类型（STOCK/ETF/CB，数据字典：security_type） */
  securityType?: string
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
  /** 渠道商调入价格区间（如 "10.50-12.80"） */
  channelBuyRange?: string
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange?: string
  /** 渠道商建议仓位（如 "30%"） */
  channelPosition?: string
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
  /** BOLL指标（上区/下区/持续突破/持续下跌，用户在股票指标中设置，每日历史记录） */
  bollStatus?: string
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
  /** 渠道商调入价格区间（如 "10.50-12.80"） */
  channelBuyRange?: string
  /** 渠道商建议止损区间（如 "9.50-10.00"） */
  channelStopLossRange?: string
  /** 渠道商建议仓位（如 "30%"） */
  channelPosition?: string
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
  /** BOLL指标（上区/下区/持续突破/持续下跌，用户在股票指标中设置，每日历史记录） */
  bollStatus?: string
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
  /** BOLL指标（创建复盘时从快照复制，完成个人复盘时从 stock_pool 实时数据固化） */
  bollStatus?: string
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
  /** 创建时同步 AI 复盘的结果标记：success-成功 failed-失败（仅创建接口返回） */
  aiStatus?: 'success' | 'failed'
  status: ReviewStatus
  note?: string
  /** 今天总体感受 */
  overallFeeling?: string
  /** 今日持仓百分比 */
  positionPercent?: number
  /** AI 复盘实际使用的 AI 模式（后端聚合：优先快照，无快照则回退当前默认模式） */
  usedAiMode?: { id: number; modeName: string } | null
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
  remark?: string
  enabled?: boolean
}

// ---------- AI 模式（大模型 + Skills 调试台） ----------
/** 绑定技能摘要（列表/详情展示用） */
export interface AiModeSkill {
  id: number
  skillName: string
  skillKey: string
}

/** AI 模式记录 */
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
  createdAt: string
  updatedAt: string
}

/** 创建/更新 AI 模式请求 */
export interface SaveAiModeDto {
  modeName?: string
  description?: string
  systemPrompt?: string
  skillIds?: number[]
  enabled?: boolean
  runMode?: 'single' | 'multi_agent'
  agentConfig?: string | null
}

/** AI 模式调试运行请求 */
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

/** AI 模式调试运行结果 */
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

/** AI 模式运行记录（历史回看） */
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
  /** 调用状态：success|error */
  status: string
  /** 调用失败的错误信息 */
  errorMessage: string | null
  /** 调用耗时（毫秒） */
  durationMs: number | null
  createdAt: string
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
