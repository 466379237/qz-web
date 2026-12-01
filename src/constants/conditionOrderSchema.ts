/**
 * 条件单统一字段表（个人复盘 / 股感训练 / 聊天确认卡共用）
 *
 * 为什么集中成一份：三处表单此前各写一套，字段名、可选类型、默认值全不一样。
 * 这里用 DoT triggerParams 的字段名当唯一口径（后端 validateTriggerParams 已与训练对齐），
 * 组件只按这份表渲染和校验，场景差异交给 adapters 转换，不再反过来污染表单。
 *
 * 已下线类型：上涨卖出（RISE_SELL）全场景删除，不再出现在任何选项里。
 * 网格统一叫「网格交易」，dayPct（按日涨跌幅）三种场景全放开。
 */
import { getPriceDigits } from '@/utils/format'
import { getSecurityType } from '@/utils/securityType'
import { minGridStep, roundByDigits } from '@/utils/trainingGrid'

/** 统一模式（大写 DoT 口径；训练小写由 adapter 转换） */
export type ConditionMode = 'GRID' | 'TP_SL' | 'PULLBACK_SELL' | 'DIP_BUY'

/** 网格涨跌类型 */
export type GridStepType = 'price' | 'pct' | 'dayPct'
/** 网格/回落/反弹的委托价方式 */
export type OrderPriceType = 'trigger' | 'close'
/** 止盈止损的委托价方式 */
export type TpOrderPriceType = 'trigger' | 'custom'

/** 网格参数 */
export interface GridConditionParams {
  stepType: GridStepType
  basePrice: number
  riseStepValue: number
  fallStepValue: number
  lower: number
  upper: number
  multipleOrder: boolean
  buyQty: number
  sellQty: number
  buyPriceType: OrderPriceType
  sellPriceType: OrderPriceType
}

/** 止盈止损参数 */
export interface TpSlConditionParams {
  basePrice: number
  tpMode: 'pct' | 'price'
  tpPct: number
  tpPrice: number
  tpTrailing: boolean
  tpTrailingPct: number
  slMode: 'pct' | 'price'
  slPct: number
  slPrice: number
  orderPriceType: TpOrderPriceType
  tpOrderPrice: number
  slOrderPrice: number
}

/** 回落卖出 / 反弹买入参数 */
export interface MonitorConditionParams {
  monitorPrice: number
  pullbackPct?: number
  bouncePct?: number
  priceMode: OrderPriceType
}

export type ConditionParams = GridConditionParams | TpSlConditionParams | MonitorConditionParams

/** 组件对外产出的统一值 */
export interface ConditionOrderValues {
  mode: ConditionMode
  /** 基础委托数量（网格取买入数量） */
  qty: number
  validDays: number
  note?: string
  /** 与 triggerParams 同构 */
  params: ConditionParams
}

/** 字段所在分组（渲染顺序即此顺序） */
export type ConditionFieldGroup = 'trigger' | 'order' | 'validity' | 'advanced'

export const CONDITION_GROUP_META: Array<{ key: ConditionFieldGroup; title: string; hint: string }> = [
  { key: 'trigger', title: '触发条件', hint: '达到条件后触发委托' },
  { key: 'order', title: '委托设置', hint: '触发后按以下设置发起委托' },
  { key: 'validity', title: '有效期与备注', hint: '' },
  { key: 'advanced', title: '高级设置', hint: '' },
]

/** 字段默认值计算上下文 */
export interface FieldContext {
  /** 现价：所有价格类默认值的锚点 */
  price: number
  digits: number
  lot: number
  minStep: number
}

export type FieldRule<T> = T | ((form: Record<string, any>, ctx: FieldContext) => T)

export interface ConditionFieldDef {
  prop: string
  label: string
  type: 'number' | 'select' | 'switch' | 'text'
  group: ConditionFieldGroup
  modes: ConditionMode[]
  /** params=写进 triggerParams；root=写在统一值顶层（qty/validDays/note） */
  scope?: 'params' | 'root'
  unit?: string
  options?: Array<{ label: string; value: string | number }>
  /** price=按证券位数；pct=2 位；int=整数 */
  precision?: 'price' | 'pct' | 'int'
  min?: FieldRule<number | undefined>
  max?: FieldRule<number | undefined>
  step?: FieldRule<number | undefined>
  defaultValue: (ctx: FieldContext) => any
  visible?: (form: Record<string, any>) => boolean
  disabled?: (form: Record<string, any>) => boolean
  tooltip?: string
}

const ALL_MODES: ConditionMode[] = ['GRID', 'TP_SL', 'PULLBACK_SELL', 'DIP_BUY']

const GRID_MODES: ConditionMode[] = ['GRID']
const TP_SL_MODES: ConditionMode[] = ['TP_SL']
const MONITOR_MODES: ConditionMode[] = ['PULLBACK_SELL', 'DIP_BUY']

const STEP_TYPE_OPTIONS = [
  { label: '按价格差', value: 'price' },
  { label: '按百分比', value: 'pct' },
  { label: '按日涨跌幅', value: 'dayPct' },
] as const

const ORDER_PRICE_TYPE_OPTIONS = [
  { label: '触发价', value: 'trigger' },
  { label: '收盘价', value: 'close' },
] as const

const TP_ORDER_PRICE_TYPE_OPTIONS = [
  { label: '触发价委托', value: 'trigger' },
  { label: '自定义', value: 'custom' },
] as const

const MODE_OPTIONS = [
  { label: '涨幅%', value: 'pct' },
  { label: '价格', value: 'price' },
] as const

const PULLBACK_MODE_OPTIONS = [
  { label: '跌幅%', value: 'pct' },
  { label: '价格', value: 'price' },
] as const

/** 模式选项（顺序固定；文案为唯一来源，网格显示「网格交易」） */
export const CONDITION_MODE_OPTIONS: Array<{ label: string; value: ConditionMode; desc: string }> = [
  {
    label: '网格交易',
    value: 'GRID',
    desc: '以基准价为锚，跌一格买入、涨一格卖出；价格超出区间自动休眠。',
  },
  {
    label: '止盈止损',
    value: 'TP_SL',
    desc: '按基准价换算止盈线和止损线；同日双触发先止损。',
  },
  {
    label: '回落卖出',
    value: 'PULLBACK_SELL',
    desc: '涨到监控价后跟踪最高价，从最高点回落达设定幅度卖出。',
  },
  {
    label: '反弹买入',
    value: 'DIP_BUY',
    desc: '跌到监控价后跟踪最低价，从最低点反弹达设定幅度买入。',
  },
]

export const CONDITION_MODE_LABEL: Record<ConditionMode, string> = {
  GRID: '网格交易',
  TP_SL: '止盈止损',
  PULLBACK_SELL: '回落卖出',
  DIP_BUY: '反弹买入',
}

const roundPrice = (value: number, ctx: FieldContext) => roundByDigits(value, ctx.digits)
const pctMin = 0.1
const pctMax = 50

/** 统一字段表；组件与 adapters 都从这里取字段名，杜绝各写一份 */
export const CONDITION_FIELDS: ConditionFieldDef[] = [
  // ---------- 网格交易 ----------
  {
    prop: 'stepType', label: '涨跌类型', type: 'select', group: 'trigger', modes: GRID_MODES,
    options: [...STEP_TYPE_OPTIONS],
    defaultValue: () => 'pct',
  },
  {
    prop: 'basePrice', label: '基准价', type: 'number', group: 'trigger', modes: ['GRID', 'TP_SL'],
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price, ctx),
    disabled: (form) => form.stepType === 'dayPct',
    tooltip: '按日涨跌幅时，每天自动取上一交易日收盘价作为基准价。',
  },
  {
    prop: 'riseStepValue', label: '股价每涨', type: 'number', group: 'trigger', modes: GRID_MODES,
    precision: 'pct',
    min: (form, ctx) => (form.stepType === 'price' ? ctx.minStep : pctMin),
    max: (form) => (form.stepType === 'price' ? undefined : pctMax),
    step: (form, ctx) => (form.stepType === 'price' ? ctx.minStep : 0.5),
    defaultValue: () => 3,
  },
  {
    prop: 'fallStepValue', label: '股价每跌', type: 'number', group: 'trigger', modes: GRID_MODES,
    precision: 'pct',
    min: (form, ctx) => (form.stepType === 'price' ? ctx.minStep : pctMin),
    max: (form) => (form.stepType === 'price' ? undefined : pctMax),
    step: (form, ctx) => (form.stepType === 'price' ? ctx.minStep : 0.5),
    defaultValue: () => 3,
  },
  {
    prop: 'lower', label: '价格下限', type: 'number', group: 'trigger', modes: GRID_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 0.88, ctx),
    tooltip: '网格只在该区间内买卖；下一买价低于下限时买入休眠。',
  },
  {
    prop: 'upper', label: '价格上限', type: 'number', group: 'trigger', modes: GRID_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 1.12, ctx),
    tooltip: '下一卖价高于上限时卖出休眠。需满足：下限 < 基准价 < 上限。',
  },

  // ---------- 止盈止损 ----------
  {
    prop: 'tpMode', label: '止盈', type: 'select', group: 'trigger', modes: TP_SL_MODES,
    options: [...MODE_OPTIONS],
    defaultValue: () => 'pct',
  },
  {
    prop: 'tpPct', label: '止盈幅度', type: 'number', group: 'trigger', modes: TP_SL_MODES,
    unit: '%', precision: 'pct', min: 0, max: 100, step: 0.5,
    defaultValue: () => 10,
    visible: (form) => form.tpMode !== 'price',
  },
  {
    prop: 'tpPrice', label: '止盈价', type: 'number', group: 'trigger', modes: TP_SL_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 1.1, ctx),
    visible: (form) => form.tpMode === 'price',
  },
  {
    prop: 'tpTrailing', label: '回落卖出', type: 'switch', group: 'trigger', modes: TP_SL_MODES,
    defaultValue: () => false,
    visible: (form) => form.tpMode !== 'price',
    tooltip: '达到止盈价仅启动跟踪，从最高价回落设定幅度时才卖出。',
  },
  {
    prop: 'tpTrailingPct', label: '回落幅度', type: 'number', group: 'trigger', modes: TP_SL_MODES,
    unit: '%', precision: 'pct', min: pctMin, max: pctMax, step: 0.5,
    defaultValue: () => 3,
    visible: (form) => form.tpMode !== 'price' && form.tpTrailing === true,
  },
  {
    prop: 'slMode', label: '止损', type: 'select', group: 'trigger', modes: TP_SL_MODES,
    options: [...PULLBACK_MODE_OPTIONS],
    defaultValue: () => 'pct',
  },
  {
    prop: 'slPct', label: '止损幅度', type: 'number', group: 'trigger', modes: TP_SL_MODES,
    unit: '%', precision: 'pct', min: 0, max: 100, step: 0.5,
    defaultValue: () => 7,
    visible: (form) => form.slMode !== 'price',
  },
  {
    prop: 'slPrice', label: '止损价', type: 'number', group: 'trigger', modes: TP_SL_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 0.93, ctx),
    visible: (form) => form.slMode === 'price',
  },

  // ---------- 回落卖出 / 反弹买入 ----------
  {
    prop: 'monitorPrice', label: '监控价', type: 'number', group: 'trigger', modes: MONITOR_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 1.05, ctx),
  },
  {
    prop: 'pullbackPct', label: '累计回落', type: 'number', group: 'trigger', modes: ['PULLBACK_SELL'],
    unit: '%', precision: 'pct', min: pctMin, max: pctMax, step: 0.5,
    defaultValue: () => 3,
  },
  {
    prop: 'bouncePct', label: '累计反弹', type: 'number', group: 'trigger', modes: ['DIP_BUY'],
    unit: '%', precision: 'pct', min: pctMin, max: pctMax, step: 0.5,
    defaultValue: () => 3,
  },

  // ---------- 委托设置 ----------
  {
    prop: 'sellPriceType', label: '卖出委托价', type: 'select', group: 'order', modes: GRID_MODES,
    options: [...ORDER_PRICE_TYPE_OPTIONS],
    defaultValue: () => 'trigger',
  },
  {
    prop: 'buyPriceType', label: '买入委托价', type: 'select', group: 'order', modes: GRID_MODES,
    options: [...ORDER_PRICE_TYPE_OPTIONS],
    defaultValue: () => 'trigger',
  },
  {
    prop: 'buyQty', label: '买入数量', type: 'number', group: 'order', modes: GRID_MODES,
    unit: '股', precision: 'int', min: (ctx) => ctx.lot, step: (ctx) => ctx.lot,
    defaultValue: (ctx) => ctx.lot,
  },
  {
    prop: 'sellQty', label: '卖出数量', type: 'number', group: 'order', modes: GRID_MODES,
    unit: '股', precision: 'int', min: (ctx) => ctx.lot, step: (ctx) => ctx.lot,
    defaultValue: (ctx) => ctx.lot,
  },
  {
    prop: 'orderPriceType', label: '委托价', type: 'select', group: 'order', modes: TP_SL_MODES,
    options: [...TP_ORDER_PRICE_TYPE_OPTIONS],
    defaultValue: () => 'trigger',
  },
  {
    prop: 'tpOrderPrice', label: '止盈委托价', type: 'number', group: 'order', modes: TP_SL_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 1.1, ctx),
    visible: (form) => form.orderPriceType === 'custom',
  },
  {
    prop: 'slOrderPrice', label: '止损委托价', type: 'number', group: 'order', modes: TP_SL_MODES,
    unit: '元', precision: 'price', min: 0,
    defaultValue: (ctx) => roundPrice(ctx.price * 0.93, ctx),
    visible: (form) => form.orderPriceType === 'custom',
  },
  {
    prop: 'priceMode', label: '委托价', type: 'select', group: 'order', modes: MONITOR_MODES,
    options: [...ORDER_PRICE_TYPE_OPTIONS],
    defaultValue: () => 'trigger',
  },
  {
    // 网格用买入/卖出数量，不再显示通用委托数量
    prop: 'qty', label: '委托数量', type: 'number', group: 'order', modes: ['TP_SL', 'PULLBACK_SELL', 'DIP_BUY'], scope: 'root',
    unit: '股', precision: 'int', min: (ctx) => ctx.lot, step: (ctx) => ctx.lot,
    defaultValue: (ctx) => ctx.lot,
  },

  // ---------- 高级设置 ----------
  {
    prop: 'multipleOrder', label: '倍数委托', type: 'switch', group: 'advanced', modes: GRID_MODES,
    defaultValue: () => false,
    tooltip: '价格一次跨越 n 格时，按 n 倍股数委托。',
  },

  // ---------- 有效期与备注 ----------
  {
    prop: 'validDays', label: '有效期', type: 'number', group: 'validity', modes: ALL_MODES, scope: 'root',
    unit: '个交易日（0 = 长期有效）', precision: 'int', min: 0, step: 1,
    defaultValue: () => 5,
  },
  {
    prop: 'note', label: '备注', type: 'text', group: 'validity', modes: ALL_MODES, scope: 'root',
    defaultValue: () => '',
  },
]

/** 按模式取可见字段（不含 visible 二级条件，组件内再判一次） */
export function fieldsOfMode(mode: ConditionMode, group?: ConditionFieldGroup): ConditionFieldDef[] {
  return CONDITION_FIELDS.filter(
    (field) => field.modes.includes(mode) && (!group || field.group === group),
  )
}

/** 按字段类型解析规则值（min/max/step 支持按当前表单联动） */
export function resolveRule<T>(
  rule: FieldRule<T> | undefined,
  form: Record<string, any>,
  ctx: FieldContext,
): T | undefined {
  return typeof rule === 'function' ? (rule as (f: Record<string, any>, c: FieldContext) => T)(form, ctx) : rule
}

/** 字段精度 → el-input-number 的 precision */
export function precisionOf(field: ConditionFieldDef, ctx: FieldContext): number {
  if (field.precision === 'price') return ctx.digits
  if (field.precision === 'int') return 0
  return 2
}

/** 步长单位：网格步长按价格差时是元，否则是 % */
export function stepUnitOf(form: Record<string, any>): string {
  return form.stepType === 'price' ? '元' : '%'
}

/** 根据证券代码构造默认值上下文 */
export function fieldContextOf(stockCode: string, price: number): FieldContext {
  const digits = getPriceDigits(stockCode)
  return {
    price: Number.isFinite(Number(price)) ? Number(price) : 0,
    digits,
    // 与后端 DOT_LOT_BY_SECURITY 对齐：股票/ETF 按 100 股，可转债按 10 张
    lot: getSecurityType(stockCode) === 'CB' ? 10 : 100,
    minStep: minGridStep(stockCode),
  }
}

/** 按模式生成全量默认值（含隐藏字段，切换模式时整体重建，避免串模式残留） */
export function buildDefaults(mode: ConditionMode, ctx: FieldContext): Record<string, any> {
  const form: Record<string, any> = { mode }
  for (const field of fieldsOfMode(mode)) form[field.prop] = field.defaultValue(ctx)
  // 反弹买入监控价按现价下方 5%，回落卖出在上方 5%
  if (mode === 'DIP_BUY') form.monitorPrice = roundPrice(ctx.price * 0.95, ctx)
  return form
}

/**
 * 与后端 validateTriggerParams / buildOrderPayload 同口径的校验。
 * 返回错误文案，null 表示通过；前端只做提示，后端仍是唯一事实来源。
 */
export function validateConditionValues(values: ConditionOrderValues, stockCode: string): string | null {
  const ctx = fieldContextOf(stockCode, Number(values.params && 'basePrice' in values.params ? values.params.basePrice : 0))
  const p = values.params as Record<string, any>
  const num = (v: unknown) => Number(v)
  const checkQty = (v: unknown, label: string): string | null => {
    const n = num(v)
    if (!Number.isInteger(n) || n <= 0) return `${label}必须为正整数`
    if (n % ctx.lot !== 0) return `${label}必须为 ${ctx.lot} 的整数倍`
    return null
  }
  const checkStep = (v: unknown, label: string, stepType: string): string | null => {
    const n = num(v)
    if (!(n > 0)) return `${label}幅度必须大于 0`
    if (stepType === 'price') {
      if (n < ctx.minStep) return `${label}格距需 ≥ ${ctx.minStep} 元`
    } else if (n < pctMin || n > pctMax) {
      return `${label}幅度需在 ${pctMin}–${pctMax}% 之间`
    }
    return null
  }

  if (!Number.isInteger(values.validDays) || values.validDays < 0) return '有效期必须为 0 或正整数'
  const qtyError = checkQty(values.qty, '委托数量')
  if (qtyError) return qtyError

  if (values.mode === 'GRID') {
    const stepType = String(p.stepType)
    if (!['price', 'pct', 'dayPct'].includes(stepType)) return '涨跌类型无效'
    const riseError = checkStep(p.riseStepValue, '股价每涨', stepType)
    if (riseError) return riseError
    const fallError = checkStep(p.fallStepValue, '股价每跌', stepType)
    if (fallError) return fallError
    const base = num(p.basePrice)
    const lower = num(p.lower)
    const upper = num(p.upper)
    if (!(base > 0)) return '基准价必须大于 0'
    if (!(lower > 0) || !(upper > 0) || !(lower < base && base < upper)) {
      return '需满足：价格下限 < 基准价 < 价格上限'
    }
    const buyError = checkQty(p.buyQty, '买入数量')
    if (buyError) return buyError
    const sellError = checkQty(p.sellQty, '卖出数量')
    if (sellError) return sellError
    if (!['trigger', 'close'].includes(String(p.buyPriceType))) return '买入委托价方式无效'
    if (!['trigger', 'close'].includes(String(p.sellPriceType))) return '卖出委托价方式无效'
    return null
  }

  if (values.mode === 'TP_SL') {
    const base = num(p.basePrice)
    if (!(base > 0)) return '基准价必须大于 0'
    if (!['pct', 'price'].includes(String(p.tpMode))) return '止盈方式无效'
    if (!['pct', 'price'].includes(String(p.slMode))) return '止损方式无效'
    const tpConfigured = p.tpMode === 'price' ? num(p.tpPrice) > 0 : num(p.tpPct) > 0
    const slConfigured = p.slMode === 'price' ? num(p.slPrice) > 0 : num(p.slPct) > 0
    if (!tpConfigured && !slConfigured) return '止盈与止损需至少设置一个'
    if (num(p.tpPct) > 100 || num(p.slPct) > 100) return '止盈/止损比例不能超过 100%'
    if (p.tpTrailing === true) {
      if (!(num(p.tpPct) > 0)) return '开启回落卖出时止盈幅度必须大于 0'
      const trailing = num(p.tpTrailingPct)
      if (trailing < pctMin || trailing > pctMax) return `回落幅度需在 ${pctMin}–${pctMax}% 之间`
    }
    if (!['trigger', 'custom'].includes(String(p.orderPriceType))) return '委托价方式无效'
    if (p.orderPriceType === 'custom' && (!(num(p.tpOrderPrice) > 0) || !(num(p.slOrderPrice) > 0))) {
      return '自定义委托价时止盈与止损委托价都必须大于 0'
    }
    return null
  }

  // 回落卖出 / 反弹买入
  if (!(num(p.monitorPrice) > 0)) return '监控价必须大于 0'
  const pctKey = values.mode === 'DIP_BUY' ? 'bouncePct' : 'pullbackPct'
  const pctLabel = values.mode === 'DIP_BUY' ? '反弹幅度' : '回落幅度'
  const pctValue = num(p[pctKey])
  if (pctValue < pctMin || pctValue > pctMax) return `${pctLabel}需在 ${pctMin}–${pctMax}% 之间`
  if (!['trigger', 'close'].includes(String(p.priceMode))) return '委托价方式无效'
  return null
}
