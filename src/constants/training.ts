/**
 * 股感训练前端常量
 * 模式定义、状态文案、选项都从这里取，避免组件里散落字符串
 */
import type { TrainingMode, TrainingOrderStatus } from '@/types'

/** 条件单模式定义 */
export interface TrainingModeDef {
  key: TrainingMode
  no: string
  name: string
  /** 一句话说明（tab 下提示 / 速查卡） */
  desc: string
}

/** 条件单模式（顺序与东方财富条件单页一致，rise_sell 为保留的自有模式） */
export const TRAINING_MODES: TrainingModeDef[] = [
  {
    key: 'grid',
    no: '01',
    name: '网格',
    desc: '以基准价为锚点，跌一格买入、涨一格卖出；触发后以网格触发价作为新基准价，价格超出区间自动休眠。',
  },
  {
    key: 'tp_sl',
    no: '02',
    name: '止盈止损',
    desc: '以基准价换算止盈线与止损线，盈利达到止盈线或亏损达到止损线卖出；同日双触发先止损。',
  },
  {
    key: 'pullback_sell',
    no: '03',
    name: '回落卖出',
    desc: '涨到监控价后开始跟踪最高价，从最高点累计回落达设定幅度卖出；可设触发次数与有效期。',
  },
  {
    key: 'dip_buy',
    no: '04',
    name: '反弹买入',
    desc: '跌到监控价后开始跟踪最低价，从最低点累计反弹达设定幅度买入；可设触发次数与有效期。',
  },
  {
    key: 'rise_sell',
    no: '05',
    name: '上涨卖出',
    desc: '涨到目标价或较成本上涨达设定幅度卖出；一次性单会预留对应可卖持仓。',
  },
]

/** 状态中文名 */
export const TRAINING_ORDER_STATUS_LABEL: Record<TrainingOrderStatus, string> = {
  pending: '待触发',
  working: '运行中',
  filled: '已成交',
  completed: '已完成',
  expired: '已过期',
  rejected: '已失败',
  cancelled: '已撤销',
  terminated: '已终止',
}

/** 有效期选项（0 = 训练结束前有效） */
export const TRAINING_VALID_DAY_OPTIONS = [
  { label: '1 个交易日', value: 1 },
  { label: '3 个交易日', value: 3 },
  { label: '5 个交易日', value: 5 },
  { label: '10 个交易日', value: 10 },
  { label: '训练结束前有效', value: 0 },
]

/** 条件单延期档位（交易日）：与后端的延期白名单保持一致 */
export const TRAINING_EXTEND_DAY_OPTIONS = [
  { label: '1 个交易日', value: 1 },
  { label: '3 个交易日', value: 3 },
  { label: '5 个交易日', value: 5 },
  { label: '10 个交易日', value: 10 },
]

/** 网格涨跌类型：按价格差 / 按百分比 / 按日涨跌幅 */
export const TRAINING_GRID_STEP_TYPES = [
  { value: 'price', label: '按价格差' },
  { value: 'pct', label: '按百分比' },
  { value: 'dayPct', label: '按日涨跌幅' },
] as const

/** 网格 / 回落卖出 / 反弹买入的委托价方式 */
export const TRAINING_ORDER_PRICE_TYPES = [
  { value: 'trigger', label: '触发价' },
  { value: 'close', label: '收盘价' },
] as const

/** 止盈止损的委托价方式 */
export const TRAINING_TP_ORDER_PRICE_TYPES = [
  { value: 'trigger', label: '触发价委托' },
  { value: 'custom', label: '自定义' },
] as const

/** 有效期限快捷档位：1日 / 1周 / 1个月 / 1年 / 3年（训练区间内 1年/3年等价训练结束前） */
export const TRAINING_PERIOD_PRESETS = [
  { label: '1日', value: 1 },
  { label: '1周', value: 5 },
  { label: '1个月', value: 20 },
  { label: '1年', value: 0 },
  { label: '3年', value: 0 },
] as const

/** 百分比网格的格距范围（%） */
export const TRAINING_GRID_STEP_PCT_RANGE = { min: 0.1, max: 50 }

/** 反弹买入的反弹幅度范围（%） */
export const TRAINING_DIP_BOUNCE_PCT_RANGE = { min: 0.1, max: 50 }

/** 回落卖出的累计回落幅度范围（%） */
export const TRAINING_PULLBACK_PCT_RANGE = { min: 0.1, max: 50 }

/** 反弹买入规则说明：与「回落卖出」镜像，按日线撮合口径调整 */
export const TRAINING_DIP_HELP = [
  { title: '策略说明', text: '跌到监控价后开始跟踪最低价，从最低点累计反弹达设定幅度时买入，避免下跌途中过早买入。' },
  { title: '监控价', text: '股价跌到或跌破该价位后开始监控并记录最低价；监控价高于当前价时立即开始监控。' },
  { title: '反弹幅度', text: '从监控期内最低价向上累计反弹达到该百分比时触发买入。' },
  { title: '委托价', text: '触发价委托按反弹触发价成交，跳空高开时按更优开盘价；收盘价成交按触发当日收盘价买入。' },
  { title: '有效期', text: '超过有效期仍未触发则自动失效；一次性单成交后结束，重复单成交后需重新跌回监控价再开启新一轮监控。' },
  { title: '日线口径', text: '训练按日K撮合，不支持日内监控时段与盘口委托价，触发价与成交价均按日K计算。' },
]

/** 回落卖出规则说明：与反弹买入镜像 */
export const TRAINING_PULLBACK_HELP = [
  { title: '策略说明', text: '涨到监控价后开始跟踪最高价，从最高点累计回落达设定幅度时卖出，避免上涨途中过早卖出。' },
  { title: '监控价', text: '股价涨到或突破该价位后开始监控并记录最高价；监控价低于当前价时立即开始监控。' },
  { title: '回落幅度', text: '从监控期内最高价向下累计回落达到该百分比时触发卖出。' },
  { title: '委托价', text: '触发价委托按回落触发价成交，跳空低开时按更优开盘价；收盘价成交按触发当日收盘价卖出。' },
  { title: '有效期', text: '超过有效期仍未触发则自动失效；一次性单成交后结束，重复单成交后需重新涨回监控价再开启新一轮监控。' },
  { title: '日线口径', text: '训练按日K撮合，不支持日内监控时段与盘口委托价，触发价与成交价均按日K计算。' },
]

/** 网格规则说明：与东方财富「网格交易条件单」名词解释对齐 */
export const TRAINING_GRID_HELP = [
  { title: '策略说明', text: '把价格区间分成若干网格，跌一格买一份、涨一格卖一份，赚取每格价差。' },
  {
    title: '基准价',
    text: '每次计算上下网格触发价的基础价格；触发后以本次网格触发价作为新基准价。按日涨跌幅时，基准价自动取上一交易日收盘价。',
  },
  {
    title: '价格区间',
    text: '只在此区间内买卖，触发价不会超出上下边界；触发价越界时对应方向进入休眠。',
  },
  { title: '倍数委托', text: '价格一次性跨越 n 个网格时，是否按 n 倍增加委托量。' },
  { title: '最小网格', text: '股票最小 0.01 元，ETF/可转债最小 0.001 元，小于此价差不触发。' },
]

/** 训练区间长度 */
export const TRAINING_RANGE_OPTIONS = [
  { label: '20 个交易日', value: 20 },
  { label: '40 个交易日', value: 40 },
  { label: '60 个交易日', value: 60 },
]

/** 播放倍速（已下线，保留常量仅供历史代码引用；新 UI 改用半场时长） */
export const TRAINING_SPEED_OPTIONS = [0.5, 1, 2, 4]

/** 播放基准间隔（毫秒）：仅日K兜底模式使用（分时不可用时） */
export const TRAINING_PLAY_BASE_MS = 1200

/** 每半场 5 分钟档数（09:30–11:30 / 13:00–15:00 各 24 档） */
export const TRAINING_MINUTE_BARS_PER_HALF = 24

/** 半场播放时长档位（秒）：默认 120s → 每档 5s */
export const TRAINING_HALF_DURATION_OPTIONS = [60, 120, 180, 240]

/** 半场播放时长默认值（秒） */
export const TRAINING_HALF_DURATION_DEFAULT = 120

/** 半场时长本地偏好 key（只影响播放手感，不参与训练结果） */
export const TRAINING_HALF_DURATION_STORAGE_KEY = 'training_half_duration_sec'

/** 分时开关配置 key（由系统配置下发，默认关闭时回退日K播放） */
export const TRAINING_MINUTE_FLAG_KEY = 'training_minute_playback_enabled'

/** 打开交易弹窗时的自动暂停时长（秒） */
export const TRAINING_TRADE_PAUSE_SEC = 10

/** 行情走势工具栏指标选项（顺序即展示顺序） */
export const TRAINING_KLINE_INDICATORS = [
  { key: 'ma3', label: 'MA3' },
  { key: 'ma6', label: 'MA6' },
  { key: 'ma8', label: 'MA8' },
  { key: 'boll', label: 'BOLL' },
  { key: 'volume', label: '成交量' },
  { key: 'macd', label: 'MACD' },
  { key: 'rsi', label: 'RSI' },
  { key: 'skdj', label: 'SKDJ' },
  { key: 'obv', label: 'OBV' },
] as const

export type TrainingKlineIndicatorKey = (typeof TRAINING_KLINE_INDICATORS)[number]['key']

/** 成绩口径说明：资产条 / 成绩统计卡 / 训练结束弹窗共用同一套措辞，避免「已实现盈亏为正但收益率为负」的误读 */
export const TRAINING_PNL_HINTS = {
  cum: '累计收益 = 最终总资产 − 初始资金，含未平仓浮动盈亏；收益率 = 累计收益 ÷ 初始资金。',
  realizedPnl: '只统计已卖出平仓的盈亏（已扣卖出费用），不包含未平仓持仓的浮动盈亏。',
  floatPnl: '浮动盈亏 =（最新收盘价 − 持仓均价）× 持仓数量，未卖出前不计入已实现盈亏。',
  winRate: '已平仓胜率只统计卖出成交，未平仓持仓不计入。',
  summary: '口径：累计收益 = 已实现盈亏 + 浮动盈亏；收益率按最终总资产（含未平仓浮动盈亏）计算。',
}
