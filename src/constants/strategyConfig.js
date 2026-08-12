/**
 * 策略配置字段定义常量
 * 所有页面共享的策略配置字段配置，一处修改全局同步
 */

/** BaseForm 字段配置数组（13 个策略字段，不含渠道商字段——渠道商字段独立卡片展示） */
export const STRATEGY_CONFIG_FIELDS = [
  // 第1行：回跌线套餐(dict) | 警戒线(禁用) | 撤离线(禁用) | 持股状态(dict)
  { prop: 'pullbackLinePackage', label: '回跌线套餐', type: 'select', dictKey: 'pullback_line', placeholder: '选择套餐', clearable: false, width: '120px' },
  { prop: 'warningLine', label: '警戒线(%)', type: 'display' },
  { prop: 'withdrawalLine', label: '撤离线(%)', type: 'display' },
  { prop: 'stockStatus', label: '持股状态', type: 'select', dictKey: 'holding_status', placeholder: '选择持股状态', width: '120px' },
  // 第2行：行业(dict，多选) | 股票来源 | 网格交易 | 交易策略
  { prop: 'industry', label: '行业', type: 'dictPicker', dictKey: 'industry', multiple: true, placeholder: '选择行业（可多选）', width: '160px' },
  { prop: 'stockSource', label: '股票来源', type: 'select', dictKey: 'stock_source', placeholder: '选择股票来源', width: '120px' },
  { prop: 'gridTrading', label: '网格交易', type: 'select', dictKey: 'grid_trading', placeholder: '选择网格交易策略', width: '120px' },
  { prop: 'tradingStrategy', label: '交易策略', type: 'select', dictKey: 'trading_strategy', placeholder: '选择交易策略', width: '120px' },
  // 第3行：股票锁定 | 金额锁定 | 备注(占2列)
  { prop: 'stockLock', label: '股票锁定', type: 'number', min: 0, placeholder: '锁定持仓数量', width: '120px' },
  { prop: 'amountLock', label: '金额锁定', type: 'number', min: 0, precision: 2, placeholder: '锁定金额', width: '120px' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '备注信息', span: 2 },
]

/**
 * 渠道商参考字段配置（调入区间/止损区间/仓位）
 * 独立折叠卡片展示（个人复盘页「渠道商参考」），仅北向大师/乘风而上/早盘之星时显示
 * 自选、可转债池、ETF池不显示；也供股池新增弹窗拼接在策略字段后使用（弹窗内用 visible 显隐）
 */
export const CHANNEL_CONFIG_FIELDS = [
  { prop: 'channelBuyRange', label: '调入区间', type: 'input', placeholder: '如 10.50-12.80', width: '150px' },
  { prop: 'channelStopLossRange', label: '止损区间', type: 'input', placeholder: '如 9.50-10.00', width: '150px' },
  { prop: 'channelPosition', label: '仓位', type: 'input', placeholder: '如 30%', width: '100px' },
]

/** 策略配置表单默认值 */
export const STRATEGY_CONFIG_DEFAULTS = {
  pullbackLinePackage: '40_70',  // 默认套餐（警戒线40/撤离线70）
  warningLine: 40,
  withdrawalLine: 70,
  stockStatus: '持有',
  industry: [],  // 行业（多选，数组形式；保存时以英文逗号拼接）
  stockSource: '',
  note: '',
  remark: '',
  gridTrading: '',
  tradingStrategy: '',
  stockLock: undefined,
  amountLock: undefined,
  // 渠道商信息（仅北向大师/乘风而上/早盘之星时显示）
  channelBuyRange: '',
  channelStopLossRange: '',
  channelPosition: '',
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