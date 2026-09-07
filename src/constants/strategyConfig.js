/**
 * 策略配置字段定义常量
 * 所有页面共享的策略配置字段配置，一处修改全局同步
 */

/** BaseForm 字段配置数组（8 个策略字段，不含渠道商/条件交易字段——各自独立卡片展示） */
export const STRATEGY_CONFIG_FIELDS = [
  // 第1行：回跌线套餐(dict) | 警戒线(禁用) | 撤离线(禁用) | 持股状态(dict)
  { prop: 'pullbackLinePackage', label: '回跌线套餐', type: 'select', dictKey: 'pullback_line', placeholder: '选择套餐', clearable: false, width: '120px' },
  { prop: 'warningLine', label: '警戒线(%)', type: 'display' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'display' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', dictKey: 'holding_status', placeholder: '选择持股状态', width: '120px' },
  { prop: 'stockType', label: '类型', type: 'select', dictKey: 'stock_type', placeholder: '选择股票类型', width: '120px' },
  // 第2行：板块(tagsSelect，多选可自由输入) | 股票来源 | 交易策略
  { prop: 'industry', label: '板块', type: 'tagsSelect', placeholder: '选择/输入板块（可多选）', width: '220px' },
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源', width: '120px' },
  { prop: 'tradingStrategy', label: '交易策略', type: 'select', dictKey: 'trading_strategy', placeholder: '选择交易策略', width: '120px' },
  // 第3行：备注(占2列)
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息', span: 2 },
]

/**
 * 条件交易字段配置（独立折叠卡片展示）
 * 止盈止损 + 回落卖出（顶点/累计回落）+ 反弹买入（低点/累计反弹）+ 移入的 网格交易/股票锁定/金额锁定
 * 新增：止盈止损扩展字段（止盈/是否回落卖出/回落百分比/止损/委托数量），网格交易扩展（基准价/卖出数量/买入数量）
 */
export const CONDITION_TRADING_FIELDS = [
  // 止盈止损字段（停止止损开关已废弃，改为仅以「止损价 stopLossPrice > 0」判定是否启动）
  // 基准价 stopLossBasePrice 已从表单移除（数据库列保留历史数据，不再展示/提交）
  { prop: 'takeProfitPrice', label: '止盈', type: 'number', min: 0, precision: 3, placeholder: '止盈价格', width: '120px' },
  { prop: 'isPullbackSell', label: '是否回落卖出', type: 'select', dictKey: 'yes_no', placeholder: '请选择', width: '120px' },
  { prop: 'pullbackSellPercent', label: '回落百分比', type: 'number', min: 0, max: 100, precision: 2, placeholder: '回落卖出百分比%', width: '120px' },
  { prop: 'stopLossPrice', label: '止损', type: 'number', min: 0, precision: 3, placeholder: '止损价格', width: '120px' },
  { prop: 'orderQuantity', label: '委托数量', type: 'number', min: 0, placeholder: '委托数量', width: '120px' },
  // 回落卖出：顶点价 + 累计回落百分比
  { prop: 'pullbackSellPeak', label: '回落顶点', type: 'number', min: 0, precision: 3, placeholder: '回落卖出顶点价', width: '120px' },
  { prop: 'pullbackSellCumulative', label: '累计回落', type: 'number', min: 0, precision: 2, placeholder: '从顶点累计回落%', width: '120px' },
  // 反弹买入：低点价 + 累计反弹百分比
  { prop: 'bounceBuyLow', label: '反弹低点', type: 'number', min: 0, precision: 3, placeholder: '反弹买入低点价', width: '120px' },
  { prop: 'bounceBuyCumulative', label: '累计反弹', type: 'number', min: 0, precision: 2, placeholder: '从低点累计反弹%', width: '120px' },
  // 移入字段：网格交易档位由固定下拉改为 涨(%)/跌(%) 自由输入（旧数据 "涨/跌" 字符串按斜杠拆开回显，保存时合并回字符串落库）
  // 展示顺序：跌(%) 在前、涨(%) 在后（先定买入档，失焦联动按 跌×1.1 补填卖出档）
  { prop: 'gridTradingDown', label: '跌(%)', type: 'number', min: 0, precision: 2, placeholder: '下跌买入%', width: '120px' },
  { prop: 'gridTradingUp', label: '涨(%)', type: 'number', min: 0, precision: 2, placeholder: '上涨卖出%', width: '120px' },
  // 网格交易扩展字段
  { prop: 'gridBasePrice', label: '基准价', type: 'number', min: 0, precision: 3, placeholder: '基准价', width: '120px' },
  { prop: 'gridSellQty', label: '卖出数量', type: 'number', min: 0, placeholder: '卖出数量', width: '120px' },
  { prop: 'gridBuyQty', label: '买入数量', type: 'number', min: 0, placeholder: '买入数量', width: '120px' },
  { prop: 'gridFrozenQty', label: '冻结数量', type: 'number', min: 0, placeholder: '冻结数量', width: '120px' },
  // 网格交易-价格下限（网格下边界价）
  { prop: 'gridPriceLowerLimit', label: '价格下限', type: 'number', min: 0, precision: 3, placeholder: '网格下边界价', width: '120px' },
  // 锁定
  { prop: 'stockLock', label: '股票锁定', type: 'number', min: 0, placeholder: '锁定持仓数量', width: '120px' },
  { prop: 'amountLock', label: '金额锁定', type: 'number', min: 0, precision: 2, placeholder: '锁定金额', width: '120px' },
]

/**
 * 条件交易类型分组定义（个人复盘页「条件交易」卡片的多选栏 + 页签展示用）
 * 将 CONDITION_TRADING_FIELDS 的字段按条件交易类型分为 5 组：
 * - 止盈止损（5字段：止盈/是否回落卖出/回落百分比/止损/委托数量，开关已废弃；基准价已移除）
 * - 网格交易（4字段：策略 + 基准价/卖出数量/买入数量）
 * - 回落卖出（顶点+累计回落）、反弹买入（低点+累计反弹）、锁定（股票+金额）：两字段组
 * 多选栏勾选 = 启动（页签展示）；未启动的类型在保存时清空其字段（见 useStrategyConfig.applyConditionTypeClearing）
 */
export const CONDITION_TRADING_GROUPS = [
  { key: 'stopProfitLoss', label: '止盈止损', props: ['takeProfitPrice', 'isPullbackSell', 'pullbackSellPercent', 'stopLossPrice', 'orderQuantity'] },
  { key: 'pullbackSell', label: '回落卖出', props: ['pullbackSellPeak', 'pullbackSellCumulative'] },
  { key: 'bounceBuy', label: '反弹买入', props: ['bounceBuyLow', 'bounceBuyCumulative'] },
  { key: 'gridTrading', label: '网格交易', props: ['gridTradingDown', 'gridTradingUp', 'gridTrading', 'gridBasePrice', 'gridSellQty', 'gridBuyQty', 'gridFrozenQty', 'gridPriceLowerLimit', 'gridFreezePoints'] },
  { key: 'lock', label: '锁定', props: ['stockLock', 'amountLock'] },
]

/**
 * 渠道商参考字段配置（调入区间/止损区间）
 * 独立折叠卡片展示（个人复盘页「渠道商参考」），仅北向大师/乘风而上/早盘之星时显示
 * 自选、可转债池、ETF池不显示；也供股池新增弹窗拼接在策略字段后使用（弹窗内用 visible 显隐）
 * 注：仓位字段已按需求从卡片移除，但数据/标签/保存链路仍保留（见 CHANNEL_FIELD_PROPS）
 */
export const CHANNEL_CONFIG_FIELDS = [
  { prop: 'channelBuyRange', label: '调入区间', type: 'input', placeholder: '如 10.50-12.80', width: '150px' },
  { prop: 'channelStopLossRange', label: '止损区间', type: 'input', placeholder: '如 9.50-10.00', width: '150px' },
]

/** 策略配置表单默认值 */
export const STRATEGY_CONFIG_DEFAULTS = {
  pullbackLinePackage: '40_70',  // 默认套餐（警戒线40/撤离线70）
  warningLine: 40,
  withdrawalLine: 70,
  stockStatus: '持有',
  stockType: 'NORMAL',
  industry: [],  // 板块（多选，数组形式；保存时以英文逗号拼接）
  stockSource: '',
  note: '',
  remark: '',
  tradingStrategy: '',
  // 渠道商信息（仅北向大师/乘风而上/早盘之星时显示）
  channelBuyRange: '',
  channelStopLossRange: '',
  channelPosition: '',
}

/** 条件交易表单默认值（与 CONDITION_TRADING_FIELDS 对应） */
export const CONDITION_TRADING_DEFAULTS = {
  // 止盈止损扩展字段（开关 stopProfitLoss 已废弃，以 stopLossPrice > 0 判定启动；基准价已从表单移除）
  takeProfitPrice: undefined,      // 止盈止损-止盈价
  isPullbackSell: '',              // 止盈止损-是否回落卖出（数据字典：yes_no，YES/NO）
  pullbackSellPercent: undefined,  // 止盈止损-回落卖出百分比(%)（仅 isPullbackSell=YES 时展示）
  stopLossPrice: undefined,        // 止盈止损-止损价
  orderQuantity: undefined,        // 止盈止损-委托数量
  stopLossSource: '',              // 止盈止损-止损价来源（WARNING/WITHDRAWAL/MA8/CUSTOM，一键填充记忆用；不由 BaseForm 渲染）
  pullbackSellPeak: undefined,     // 回落卖出-顶点价
  pullbackSellCumulative: undefined, // 回落卖出-累计回落(%)
  bounceBuyLow: undefined,         // 反弹买入-低点价
  bounceBuyCumulative: undefined,  // 反弹买入-累计反弹(%)
  gridTradingUp: undefined,            // 网格交易-涨(%):档位前段（旧字符串数据按斜杠拆分注入，保存时与跌(%)合并回 "涨/跌" 字符串）
  gridTradingDown: undefined,          // 网格交易-跌(%):档位后段
  // 网格交易扩展字段
  gridBasePrice: undefined,        // 网格交易-基准价
  gridSellQty: undefined,          // 网格交易-卖出数量
  gridBuyQty: undefined,           // 网格交易-买入数量
  gridFrozenQty: undefined,        // 网格交易-冻结数量（冻结、不参与自动买卖的股数）
  gridPriceLowerLimit: undefined,  // 网格交易-价格下限（网格下边界价）
  gridFreezePoints: [],            // 网格交易-冻结点列表
  stockLock: undefined,            // 股票锁定（与金额锁定二选一）
  amountLock: undefined,           // 金额锁定（与股票锁定二选一）
}

/** 渠道商字段 prop 列表（调入区间/止损区间/仓位） */
export const CHANNEL_FIELD_PROPS = ['channelBuyRange', 'channelStopLossRange', 'channelPosition']

/**
 * 渠道商来源白名单（北向大师 / 乘风而上 / 早盘之星）
 * 自选、可转债池(CB_POOL)、ETF池(ETF_POOL) 等非渠道商来源不展示「渠道商参考」
 * 兼容历史中文值
 */
export const CHANNEL_STOCK_SOURCES = [
  'NORTH_MASTER', 'RIDE_THE_WIND', 'MORNING_STAR',
  '北向大师', '乘风而上', '早盘之星',
]

/**
 * 是否渠道商来源（仅白名单内渠道商为 true）
 * 股票来源存数据字典值（SELF_SELECT/NORTH_MASTER/CB_POOL/...）
 * @param {string} source 股票来源值
 */
export function isChannelStockSource(source) {
  if (!source) return false
  return CHANNEL_STOCK_SOURCES.includes(source)
}

/**
 * 股票来源历史别名 → 字典 value
 * 库内曾直存中文标签（如「东方财富自选」），与 dict_value（SELF_SELECT）不一致时
 * el-select 无法命中选项，界面会显示成空占位「选择股票来源」
 */
const STOCK_SOURCE_ALIASES = {
  东方财富自选: 'SELF_SELECT',
  自选: 'SELF_SELECT',
  北向大师: 'NORTH_MASTER',
  乘风而上: 'RIDE_THE_WIND',
  早盘之星: 'MORNING_STAR',
  可转债池: 'CB_POOL',
  ETF池: 'ETF_POOL',
}

/** 合法字典 value 集合（用于透传已规范编码） */
const STOCK_SOURCE_CODES = new Set([
  'SELF_SELECT', 'NORTH_MASTER', 'RIDE_THE_WIND', 'MORNING_STAR', 'CB_POOL', 'ETF_POOL',
])

/**
 * 归一化股票来源为数据字典 value
 * @param {string|null|undefined} source 原始来源（可能是中文别名或编码）
 * @returns {string} 字典 value；无法识别时返回原值（便于排查），空则 ''
 */
export function normalizeStockSource(source) {
  if (source == null || source === '') return ''
  const raw = String(source).trim()
  if (!raw) return ''
  if (STOCK_SOURCE_CODES.has(raw)) return raw
  if (STOCK_SOURCE_ALIASES[raw]) return STOCK_SOURCE_ALIASES[raw]
  return raw
}

/**
 * 解析下拉框套餐值，如 '40_70' → { warningLine: 40, withdrawalLine: 70 }
 * 格式异常或空值时返回 null
 */
export function parsePullbackLinePackage(val) {
  if (!val) return null
  const parts = val.split('_')
  if (parts.length < 2) return null
  const warningLine = Number(parts[0])
  const withdrawalLine = Number(parts[1])
  if (!Number.isFinite(warningLine) || !Number.isFinite(withdrawalLine)) return null
  return { warningLine, withdrawalLine }
}