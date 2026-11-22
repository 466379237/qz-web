/*
 * 首页卡片目录与默认顺序常量
 * 供首页动态渲染与 settings/common 排序面板共用，保证两侧卡片集合一致。
 * KpiOverview（顶部统计条）固定置顶，不在目录内，不参与排序。
 * 布局约定：按配置顺序前 3 张 3 列并排一行，其余 2 列瀑布流展示。
 */
import { defineAsyncComponent } from 'vue'
import type { Component } from 'vue'

/** 首页卡片顺序存储的 sys_configs.configKey */
export const HOME_CARD_CONFIG_KEY = 'home_card_order'

/** 首页卡片启停（启用卡片 id 数组）存储的 sys_configs.configKey */
export const HOME_CARD_ENABLED_CONFIG_KEY = 'home_card_enabled'

/** 首页卡片顺序/启停所属配置分组 */
export const HOME_CARD_CONFIG_GROUP = 'home'

/** 各卡片组件（懒加载，避免首页全量预加载） */
const MarketBreadthCard = defineAsyncComponent(() => import('@/views/home/components/MarketBreadthCard.vue'))
const PendingPlansCard = defineAsyncComponent(() => import('@/views/home/components/PendingPlansCard.vue'))
const MemoCard = defineAsyncComponent(() => import('@/views/home/components/MemoCard.vue'))
const StopLossRiskPanel = defineAsyncComponent(() => import('@/views/home/components/StopLossRiskPanel.vue'))
const HotspotTodayCard = defineAsyncComponent(() => import('@/views/home/components/HotspotTodayCard.vue'))
const WeekAnalysisCard = defineAsyncComponent(() => import('@/views/home/components/WeekAnalysisCard.vue'))
const SourceRatioCard = defineAsyncComponent(() => import('@/views/home/components/SourceRatioCard.vue'))
const WatchStocksCard = defineAsyncComponent(() => import('@/views/home/components/WatchStocksCard.vue'))
const MonthSectorPlanCard = defineAsyncComponent(() => import('@/views/home/components/MonthSectorPlanCard.vue'))
const DirectionStockCard = defineAsyncComponent(() => import('@/views/home/components/DirectionStockCard.vue'))
const SectorMa38DirectionCard = defineAsyncComponent(() => import('@/views/home/components/SectorMa38DirectionCard.vue'))
const GridMonitorCard = defineAsyncComponent(() => import('@/views/home/components/GridMonitorCard.vue'))
const DoTCard = defineAsyncComponent(() => import('@/views/home/components/DoTCard.vue'))
const HoldingsChangeCard = defineAsyncComponent(() => import('@/views/home/components/HoldingsChangeCard.vue'))

/** 首页卡片默认展示顺序（即原始固定顺序） */
export const HOME_CARD_DEFAULT_ORDER: string[] = [
  'marketBreadth',
  'gridMonitor',
  'doT',
  'pendingPlans',
  'memos',
  'stopLossRisk',
  'hotspotToday',
  'weekAnalysis',
  'sourceRatio',
  'watchStocks',
  'monthSectorPlan',
  'directionStocks',
  'sectorBull',
  'sectorBear',
]

/** 首页排序面板可选的展示名称映射（与目录 id 对应） */
export const HOME_CARD_NAME_MAP: Record<string, string> = {
  marketBreadth: '风向（大盘广度）',
  gridMonitor: '网格交易信号',
  doT: '日内做T',
  pendingPlans: '待办事件',
  memos: '备忘录',
  stopLossRisk: '临近止损（紧急/预警/其他）',
  hotspotToday: '热点风向·今天',
  weekAnalysis: '周分析',
  sourceRatio: '来源占比',
  watchStocks: '关注股票',
  monthSectorPlan: '本月板块计划',
  directionStocks: '战法方向（看涨/看跌）',
  sectorBull: '板块评分 · 看涨',
  sectorBear: '板块评分 · 看跌',
  holdingsChange: '持仓盈亏榜（交易日模式）',
}

/** 首页卡片目录：按 id 建立组件引用映射，供首页 v-for 动态渲染 */
export const HOME_CARD_COMPONENT_MAP: Record<string, Component> = {
  marketBreadth: MarketBreadthCard,
  gridMonitor: GridMonitorCard,
  doT: DoTCard,
  pendingPlans: PendingPlansCard,
  memos: MemoCard,
  stopLossRisk: StopLossRiskPanel,
  hotspotToday: HotspotTodayCard,
  weekAnalysis: WeekAnalysisCard,
  sourceRatio: SourceRatioCard,
  watchStocks: WatchStocksCard,
  monthSectorPlan: MonthSectorPlanCard,
  directionStocks: DirectionStockCard,
  sectorBull: SectorMa38DirectionCard,
  sectorBear: SectorMa38DirectionCard,
  holdingsChange: HoldingsChangeCard,
}

/*
 * 四模式改版（方案A · 分区聚焦）：
 * - 交易日模式按 HOME_MODE_TRADING_ORDER 静态布局（信号区→止损行→主区→周月速览），
 *   不依赖 home_card_order 拖拽顺序；
 * - 周复盘/月复盘模式沿用现有 home_card_order + home_card_enabled 配置全量渲染；
 * - 外盘模式为独立页签，不参与卡片目录，数据由工作流 market_overseas_index_v1 获取。
 */

/** 首页模式定义（id 与切换器副标题） */
export const HOME_MODES = [
  { id: 'trading', label: '交易日', sub: '盘中 / 复盘日' },
  { id: 'weekly', label: '周复盘', sub: '周末固定动作' },
  { id: 'monthly', label: '月复盘', sub: '月初固定动作' },
  { id: 'overseas', label: '外盘', sub: '韩日美港' },
] as const

export type HomeModeId = (typeof HOME_MODES)[number]['id']

/** 交易日模式卡片布局顺序：信号区 3 张 → 止损行组 → 主区（持仓盈亏榜+战法方向）→ 次区（板块热度） */
export const HOME_MODE_TRADING_ORDER: string[] = [
  'marketBreadth',
  'gridMonitor',
  'doT',
  'stopLossRisk',
  'holdingsChange',
  'directionStocks',
  'hotspotToday',
]

/** 交易日模式隐藏的卡片（周复盘/月复盘模式仍按现有配置渲染） */
export const HOME_MODE_TRADING_HIDDEN_IDS: string[] = [
  'pendingPlans',
  'memos',
  'sourceRatio',
  'watchStocks',
  'monthSectorPlan',
  'sectorBull',
  'sectorBear',
]

/** 周·月速览折叠条内嵌卡片（交易日模式底部） */
export const HOME_DIGEST_CARD_IDS: string[] = ['weekAnalysis', 'monthSectorPlan', 'memos']

/**
 * 校验首页模式 id，非法值回退 trading。
 */
export function normalizeHomeMode(mode: string | null | undefined): HomeModeId {
  const known = new Set(HOME_MODES.map((m) => m.id))
  return known.has(mode as HomeModeId) ? (mode as HomeModeId) : 'trading'
}

/**
 * 行组卡片 id 集合：行组在首页独占整行，内部自行渲染多张并排卡片，
 * 不参与「前 3 张三列 / 其余双列瀑布流」的普通布局。
 * 排序面板中仍作为 1 个整体单元存在（id 不拆，配置零迁移）。
 */
export const HOME_ROW_GROUP_IDS: string[] = ['stopLossRisk']

/** 判断卡片 id 是否为独占整行的行组 */
export function isHomeRowGroup(id: string): boolean {
  return HOME_ROW_GROUP_IDS.includes(id)
}

/**
 * 历史卡片 id 别名：看涨/看跌原为两张独立卡片，现已合并为一张页签卡 directionStocks。
 * 存量 sys_configs 中可能仍保存旧 id，规范化时统一映射，避免排序位置丢失或被追加到末尾。
 */
const HOME_CARD_LEGACY_ID_MAP: Record<string, string> = {
  directionUp: 'directionStocks',
  directionDown: 'directionStocks',
}

/** 旧卡片 id 归一为新 id（未知 id 原样返回，交由后续已知性过滤处理） */
function normalizeCardId(id: string): string {
  return HOME_CARD_LEGACY_ID_MAP[id] ?? id
}

/**
 * 校验并规范化首页卡片顺序：
 * - 旧 id 先按别名归一（directionUp/directionDown → directionStocks）；
 * - 仅保留目录中已知的 id，未知 id 剔除；
 * - 补齐目录中缺失的 id（按默认顺序追加在末尾）；
 * - 保证返回结果包含且仅包含全部默认卡片 id。
 */
export function normalizeHomeOrder(order: string[]): string[] {
  const known = new Set(Object.keys(HOME_CARD_COMPONENT_MAP))
  const seen = new Set<string>()
  const result: string[] = []
  for (const rawId of order) {
    const id = normalizeCardId(rawId)
    if (known.has(id) && !seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  for (const id of HOME_CARD_DEFAULT_ORDER) {
    if (!seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  return result
}

/** 上移工具：将 index 处元素向上（靠近顶部）移动一位，返回新数组 */
export function moveUp<T>(arr: T[], index: number): T[] {
  if (index <= 0) return arr
  const next = arr.slice()
  ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
  return next
}

/** 下移工具：将 index 处元素向下移动一位，返回新数组 */
export function moveDown<T>(arr: T[], index: number): T[] {
  if (index >= arr.length - 1) return arr
  const next = arr.slice()
  ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
  return next
}

/**
 * 首页卡片全部启用的基线：即默认顺序全集。
 * 用于「缺省/未配置」与「显式全部启用」场景，避免与「全部停用（空数组）」混淆。
 */
export function defaultHomeEnabled(): string[] {
  return [...HOME_CARD_DEFAULT_ORDER]
}

/**
 * 校验并规范化首页卡片启停集合（启用的 id 数组）：
 * - 旧 id 先按别名归一（directionUp/directionDown → directionStocks）；
 * - 仅保留目录中已知的 id，未知 id 剔除；
 * - 去重（保序）；
 * - 显式传空数组（全部停用）时原样保留空数组，不做兜底补全。
 */
export function normalizeHomeEnabled(enabled: string[]): string[] {
  const known = new Set(Object.keys(HOME_CARD_COMPONENT_MAP))
  const seen = new Set<string>()
  const result: string[] = []
  for (const rawId of enabled) {
    const id = normalizeCardId(rawId)
    if (known.has(id) && !seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  return result
}