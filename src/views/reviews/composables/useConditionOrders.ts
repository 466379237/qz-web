/**
 * 个股复盘「交易记录」卡片的条件单视图模型。
 *
 * 为什么独立成 composable：
 * 卡片要在「汇总 KPI / 状态分组 / 统一排序 / 临期高亮」之间共享同一批派生数据，
 * 散落在组件里会让模板与计算互相缠绕、单文件超限；抽出来后父组件只负责拼装 UI。
 *
 * 数据源：DoT 记录（intraday_t_records）中带 triggerMode 的条件单。
 * 在库 4 类 = 网格 / 止盈止损 / 回落卖出 / 反弹买入；其中「网格交易」不进条件单口径（见 EXCLUDED_MODES），
 * 历史「上涨卖出」做展示降级，不再提供入口。
 */
import { computed, ref, type Ref } from 'vue'
import type { DoTDirection, DoTRecord, DoTTriggerMode } from '@/types/doT'
import { DOT_TRIGGER_MODE_LABEL } from '@/constants/doTEntry'

/** 状态分组（固定顺序：待成交 → 部分成交 → 已成交 → 已撤销） */
export type ConditionBucket = 'pending' | 'partial' | 'filled' | 'cancelled'
/** 临期等级：none=无 / soon2=2 日内 / soon1=1 日内（含当日与已过期） */
export type ExpireLevel = 'none' | 'soon2' | 'soon1'
/** 统一排序维度（组内重排，组顺序固定） */
export type SortKey = 'validUntil' | 'triggerPrice' | 'createdAt'

export interface ConditionBucketMeta {
  label: string
  tagType: 'warning' | 'primary' | 'success' | 'info'
}

/** 分组文案与颜色（唯一来源，行 tag 与汇总 chip 共用） */
export const CONDITION_BUCKET_META: Record<ConditionBucket, ConditionBucketMeta> = {
  pending: { label: '待成交', tagType: 'warning' },
  partial: { label: '部分成交', tagType: 'primary' },
  filled: { label: '已成交', tagType: 'success' },
  cancelled: { label: '已撤销', tagType: 'info' },
}

export const CONDITION_BUCKET_ORDER: ConditionBucket[] = ['pending', 'partial', 'filled', 'cancelled']

/** 排序下拉选项（文案与默认值） */
export const CONDITION_SORT_OPTIONS: Array<{ label: string; value: SortKey }> = [
  { label: '有效期近→远', value: 'validUntil' },
  { label: '触发价低→高', value: 'triggerPrice' },
  { label: '创建时间新→旧', value: 'createdAt' },
]

/** 在库 4 类条件单（不含已下线的上涨卖出） */
export type KeptConditionMode = Extract<DoTTriggerMode, 'DIP_BUY' | 'PULLBACK_SELL' | 'TP_SL' | 'GRID'>

/**
 * 不进条件单口径的模式：网格交易。
 *
 * 为什么排除：网格没有「定量」—— 它是一组按档位反复买卖的规则（每格买多少/卖多少），
 * 没有一笔计划股数，也不计入做T数（T 数只统计有明确股数的条件单）。
 * 塞进列表会让「计划/已成交/剩余/进度」这些 KPI 失真，所以列表、状态分布、数量汇总全部不参与；
 * 网格本身仍在卡片下方「条件交易配置」里维护。
 */
const EXCLUDED_MODES = new Set<string>(['GRID'])

/** 条件单表单产出的草稿：父组件据此调用 createDoTRecord 落库 */
export interface ConditionOrderDraft {
  triggerMode: KeptConditionMode
  direction: DoTDirection
  openPrice: number
  openQty: number
  triggerParams: Record<string, unknown>
  note?: string
}

/** 单条条件单的派生视图模型（行渲染与 KPI 共用） */
export interface ConditionOrderVM {
  record: DoTRecord
  bucket: ConditionBucket
  mode: DoTTriggerMode
  typeLabel: string
  /** 历史「上涨卖出」：灰显、标注已下线，不再允许新建 */
  isLegacy: boolean
  validUntil: string | null
  expireLevel: ExpireLevel
  /** 用于「触发价低→高」排序的代表价 */
  triggerPrice: number | null
  /** 用于「触发价区间」KPI 的全部价格端点（网格取下/上边界，止盈止损取止盈+止损） */
  rangePrices: number[]
  planQty: number
  executedQty: number
  remainingQty: number
  /** 异常：成交数量超过计划数量（类比 buy_plans 的 EXCEEDED） */
  anomaly: boolean
  /** 这笔做T数是否已并入基数（并入后不再给「转换」入口） */
  converted: boolean
}

function num(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** 解析 YYYY-MM-DD（后端 DATE 可能带回 ISO 时间串，统一截前 10 位） */
function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).slice(0, 10))
  if (!m) return null
  // 用 UTC 构造避免本地时区/DST 导致的跨日偏移
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

function formatDate(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 有效期至 = 起始日 + validDays（自然日近似）。
 * 暂用自然日：前端无交易日历工具，临期只是高亮提醒，周末偏差可接受；
 * 后续若接入交易日历，只改这里即可。
 */
function computeValidUntil(record: DoTRecord): string | null {
  const validDays = Number(record.triggerParams?.validDays)
  if (!Number.isInteger(validDays) || validDays <= 0) return null
  const start = parseDate(record.openTime) || parseDate(record.createdAt)
  if (!start) return null
  const end = new Date(start.getTime() + validDays * 86400_000)
  return formatDate(end)
}

/** 距今天数（自然日，≤0 表示已到/过期） */
function daysUntil(dateStr: string): number {
  const target = parseDate(dateStr)
  if (!target) return Number.POSITIVE_INFINITY
  const today = new Date()
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((target.getTime() - todayUtc) / 86400_000)
}

function expireLevelOf(validUntil: string | null): ExpireLevel {
  if (!validUntil) return 'none'
  const d = daysUntil(validUntil)
  if (d <= 1) return 'soon1'
  if (d <= 2) return 'soon2'
  return 'none'
}

/**
 * 状态分桶：优先看条件单撤销状态，其次看 T 记录成交状态。
 * EXPIRED/ABANDONED 归入「已成交」桶弱化展示（同为终结态，避免凭空多一个分组打乱原型四分组）。
 */
function bucketOf(record: DoTRecord): ConditionBucket {
  if (record.conditionOrderStatus === 'CANCELLED') return 'cancelled'
  if (record.status === 'FILLED') return 'filled'
  if (record.status === 'PARTIAL') return 'partial'
  if (record.status === 'EXPIRED' || record.status === 'ABANDONED') return 'filled'
  return 'pending'
}

/** 提取触发价相关端点（排序代表价 + 区间 KPI 用全部端点） */
function extractPrices(record: DoTRecord): { triggerPrice: number | null; range: number[] } {
  const p = record.triggerParams || {}
  const base = num(p.basePrice)
  switch (record.triggerMode) {
    case 'TP_SL': {
      const vals: number[] = []
      const tp = num(p.tpPrice)
      const sl = num(p.slPrice)
      if (tp) vals.push(tp)
      if (sl) vals.push(sl)
      // 只给了百分比时，用基准价换算出端点参与区间展示
      if (base) {
        const tpPct = num(p.tpPct)
        const slPct = num(p.slPct)
        if (tpPct && !tp) vals.push(Number((base * (1 + tpPct / 100)).toFixed(3)))
        if (slPct && !sl) vals.push(Number((base * (1 - slPct / 100)).toFixed(3)))
      }
      return { triggerPrice: vals[0] ?? base ?? null, range: vals }
    }
    case 'PULLBACK_SELL':
    case 'DIP_BUY': {
      const monitor = num(p.monitorPrice)
      return { triggerPrice: monitor, range: monitor ? [monitor] : [] }
    }
    case 'RISE_SELL': {
      const target = num(p.targetPrice)
      return { triggerPrice: target, range: target ? [target] : [] }
    }
    default:
      return { triggerPrice: null, range: [] }
  }
}

function buildVM(record: DoTRecord): ConditionOrderVM {
  const mode = record.triggerMode as DoTTriggerMode
  const validUntil = computeValidUntil(record)
  const prices = extractPrices(record)
  const executedQty = Number(record.closeQty) || 0
  const planQty = Number(record.openQty) || 0
  return {
    record,
    bucket: bucketOf(record),
    mode,
    typeLabel: DOT_TRIGGER_MODE_LABEL[mode] ?? mode,
    isLegacy: mode === 'RISE_SELL',
    validUntil,
    expireLevel: expireLevelOf(validUntil),
    triggerPrice: prices.triggerPrice,
    rangePrices: prices.range,
    planQty,
    executedQty,
    remainingQty: Math.max(0, planQty - executedQty),
    anomaly: executedQty > planQty,
    converted: Boolean(record.baselineConvertedAt),
  }
}

const sortComparators: Record<SortKey, (a: ConditionOrderVM, b: ConditionOrderVM) => number> = {
  // 有效期近的在前；无有效期（训练结束前有效）排最后
  validUntil: (a, b) => {
    if (!a.validUntil && !b.validUntil) return 0
    if (!a.validUntil) return 1
    if (!b.validUntil) return -1
    return a.validUntil.localeCompare(b.validUntil)
  },
  triggerPrice: (a, b) => {
    if (a.triggerPrice == null && b.triggerPrice == null) return 0
    if (a.triggerPrice == null) return 1
    if (b.triggerPrice == null) return -1
    return a.triggerPrice - b.triggerPrice
  },
  // 创建时间新→旧
  createdAt: (a, b) => (b.record.createdAt || '').localeCompare(a.record.createdAt || ''),
}

export interface ConditionGroup {
  bucket: ConditionBucket
  items: ConditionOrderVM[]
}

export interface ConditionSummary {
  counts: Record<ConditionBucket, number>
  totalPlan: number
  totalExecuted: number
  remaining: number
  progress: number
  rangeMin: number | null
  rangeMax: number | null
  expiringSoon1: number
  expiringSoon2: number
}

/**
 * @param records 原始 DoT 记录列表（含非条件单，内部会过滤）
 */
export function useConditionOrders(records: Ref<DoTRecord[]>) {
  /** 当前排序维度 */
  const sortKey = ref<SortKey>('validUntil')
  /** 点击汇总 chip 激活的状态筛选；null=不筛选 */
  const activeBucket = ref<ConditionBucket | null>(null)
  /** 点击临期提醒后仅高亮临期行 */
  const highlightExpiring = ref(false)

  /** 全部条件单（已派生；网格交易没有定量，不进条件单口径） */
  const orders = computed<ConditionOrderVM[]>(() =>
    records.value
      .filter((r) => !!r.triggerMode && !EXCLUDED_MODES.has(r.triggerMode))
      .map(buildVM),
  )

  /** 命中当前筛选的条件单 */
  const visibleOrders = computed(() =>
    orders.value.filter(
      (o) =>
        (!activeBucket.value || o.bucket === activeBucket.value)
        && (!highlightExpiring.value || o.expireLevel !== 'none'),
    ),
  )

  /** 分组（固定顺序；筛选激活时只保留命中组，其余组隐藏） */
  const groups = computed<ConditionGroup[]>(() => {
    const list = activeBucket.value || highlightExpiring.value ? visibleOrders.value : orders.value
    return CONDITION_BUCKET_ORDER.map((bucket) => {
      const items = list
        .filter((o) => o.bucket === bucket)
        .slice()
        .sort(sortComparators[sortKey.value])
      return { bucket, items }
    })
  })

  /** 汇总 KPI（始终基于全量条件单，不受列表筛选影响） */
  const summary = computed<ConditionSummary>(() => {
    const counts: Record<ConditionBucket, number> = { pending: 0, partial: 0, filled: 0, cancelled: 0 }
    let totalPlan = 0
    let totalExecuted = 0
    let rangeMin: number | null = null
    let rangeMax: number | null = null
    let expiringSoon1 = 0
    let expiringSoon2 = 0
    for (const o of orders.value) {
      counts[o.bucket] += 1
      totalPlan += o.planQty
      totalExecuted += o.executedQty
      for (const p of o.rangePrices) {
        if (rangeMin == null || p < rangeMin) rangeMin = p
        if (rangeMax == null || p > rangeMax) rangeMax = p
      }
      if (o.expireLevel === 'soon1') expiringSoon1 += 1
      else if (o.expireLevel === 'soon2') expiringSoon2 += 1
    }
    const remaining = Math.max(0, totalPlan - totalExecuted)
    const progress = totalPlan > 0 ? Math.min(1, totalExecuted / totalPlan) : 0
    return { counts, totalPlan, totalExecuted, remaining, progress, rangeMin, rangeMax, expiringSoon1, expiringSoon2 }
  })

  function setSort(key: SortKey) {
    sortKey.value = key
  }

  /** 点击状态 chip：再次点击同一状态则取消筛选 */
  function toggleBucket(bucket: ConditionBucket) {
    highlightExpiring.value = false
    activeBucket.value = activeBucket.value === bucket ? null : bucket
  }

  function toggleExpiringHighlight() {
    activeBucket.value = null
    highlightExpiring.value = !highlightExpiring.value
  }

  function clearFilters() {
    activeBucket.value = null
    highlightExpiring.value = false
  }

  return {
    orders,
    visibleOrders,
    groups,
    summary,
    sortKey,
    activeBucket,
    highlightExpiring,
    setSort,
    toggleBucket,
    toggleExpiringHighlight,
    clearFilters,
  }
}
