<!--
 * 系统首页（四模式 · 方案A 分区聚焦）
 * 顶部模式切换器（交易日/周复盘/月复盘/外盘，localStorage 记忆 + 交易日自动默认）：
 * - 交易日模式：静态布局（信号区3列 → 止损行组 → 持仓盈亏榜+战法看涨 → 板块热度+战法看跌 → 周·月速览折叠条）；
 * - 周复盘/月复盘模式：沿用 KPI 条 + sys_configs 配置顺序动态渲染（前3张3列，其余2列瀑布流）；
 * - 外盘模式：独立数据源（工作流取数），不展示 A 股 KPI，卡片自身每 60s 轮询。
 * 数据来源：GET /api/v1/home/overview（聚合，含 riskStocks）
 *          + GET /api/v1/investment/hotspots/snapshot（热点快照）
 *          + GET /api/v1/investment/market/breadth（大盘广度，风向卡自取）
-->
<template>
  <div class="home-page">
    <!-- 外盘页签：独立数据源，不展示 A 股 KPI，也不受首页聚合 loading 阻塞 -->
    <template v-if="isOverseasMode">
      <div class="home-toolbar">
        <HomeModeTabs />
        <el-button size="small" @click="refresh">刷新</el-button>
      </div>
      <OverseasMarketCard ref="overseasCardRef" />
    </template>

    <div v-else-if="loading" style="padding: 40px; text-align: center;">
      <el-skeleton :rows="8" animated />
    </div>

    <div v-else>
      <el-alert
        v-if="error"
        type="error"
        :title="error"
        show-icon
        :closable="false"
        class="home-page__alert"
      />

      <div class="home-toolbar">
        <HomeModeTabs />
        <el-button size="small" :loading="loading" @click="refresh">刷新</el-button>
      </div>

      <!-- 顶部 KPI 统计条（固定置顶） -->
      <KpiOverview :holdings="overview.holdings" />

      <!-- 交易日模式：静态分区布局（不依赖 home_card_order 配置） -->
      <template v-if="isTradingMode">
        <!-- 信号区：风向 / 网格 / 做T 3 列并排 -->
        <div class="home-featured">
          <component
            v-for="card in tradingSignalCards"
            :key="card.id"
            :is="card.component"
            v-bind="card.props"
            :ref="(el: any) => handleCardRef(card.id, el)"
          />
        </div>

        <!-- 止损行组：独占整行 -->
        <div class="home-row-group">
          <component
            :is="tradingRiskCard.component"
            v-bind="tradingRiskCard.props"
          />
        </div>

        <!-- 主区：持仓盈亏榜（2/3） + 战法方向看涨（1/3） -->
        <div class="home-trading-main">
          <component :is="tradingMainCards[0].component" v-bind="tradingMainCards[0].props" />
          <div class="home-trading-main__side">
            <component :is="tradingMainCards[1].component" v-bind="tradingMainCards[1].props" />
          </div>
        </div>

        <!-- 次区：热点风向 · 今天 + 战法方向看跌 -->
        <div class="home-trading-second">
          <component :is="tradingSecondCards[0].component" v-bind="tradingSecondCards[0].props" />
          <component :is="tradingSecondCards[1].component" v-bind="tradingSecondCards[1].props" />
        </div>

        <!-- 周·月速览：默认收起，展开显示周分析 / 本月板块计划 / 备忘录 -->
        <HomeDigestBar>
          <component
            v-for="card in digestCards"
            :key="card.id"
            :is="card.component"
            v-bind="card.props"
            :ref="(el: any) => handleCardRef(card.id, el)"
          />
        </HomeDigestBar>
      </template>

      <!-- 周复盘/月复盘模式：按配置顺序线性分段（featured / rowGroup / waterfall） -->
      <template v-else>
        <template v-for="(seg, segIndex) in renderSegments" :key="`${seg.type}-${segIndex}`">
          <!-- 首批普通卡：3 列并排一行 -->
          <div v-if="seg.type === 'featured'" class="home-featured">
            <component
              v-for="card in seg.cards"
              :key="card.id"
              :is="card.component"
              v-bind="card.props"
              :ref="(el: any) => handleCardRef(card.id, el)"
            />
          </div>

          <!-- 行组：整行独占（如临近止损三卡同排），不进入双列瀑布流 -->
          <div v-else-if="seg.type === 'rowGroup'" class="home-row-group">
            <component
              :is="seg.card.component"
              v-bind="seg.card.props"
              :ref="(el: any) => handleCardRef(seg.card.id, el)"
            />
          </div>

          <!-- 其余普通卡：2 列瀑布流（类似小红书，按 DOM 顺序自上而下填充） -->
          <div v-else-if="seg.cards.length" class="home-waterfall">
            <div v-for="card in seg.cards" :key="card.id" class="home-waterfall__item">
              <component
                :is="card.component"
                v-bind="card.props"
                :ref="(el: any) => handleCardRef(card.id, el)"
              />
            </div>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HomePage' })

import { ref, computed, onMounted, defineAsyncComponent } from 'vue'
import type { Component } from 'vue'
import { getHomeOverview } from '@/api/home'
import { getHotspotSnapshot } from '@/api/hotspot'
import { getSysConfigByKey } from '@/api/sysConfig'
import type { HomeOverview } from '@/types'
import type { HotspotsChartBundle } from '@/views/investment/hotspotsChartData'
import {
  HOME_CARD_CONFIG_KEY,
  HOME_CARD_ENABLED_CONFIG_KEY,
  HOME_CARD_COMPONENT_MAP,
  HOME_CARD_DEFAULT_ORDER,
  HOME_MODE_TRADING_ORDER,
  HOME_DIGEST_CARD_IDS,
  isHomeRowGroup,
  normalizeHomeOrder,
  normalizeHomeEnabled,
} from '@/constants/homeConfig'
import { useHomeMode } from '@/composables/useHomeMode'
import KpiOverview from './components/KpiOverview.vue'
import HomeModeTabs from './components/HomeModeTabs.vue'
import HomeDigestBar from './components/HomeDigestBar.vue'
import type MarketBreadthCard from './components/MarketBreadthCard.vue'

/** 外盘行情卡片（仅外盘页签使用，异步加载避免首屏多余请求） */
const OverseasMarketCard = defineAsyncComponent(() => import('./components/OverseasMarketCard.vue'))

/** 首页模式（交易日/周复盘/月复盘/外盘） */
const { currentMode } = useHomeMode()
/** 是否交易日模式：使用静态分区布局，其余模式沿用配置驱动渲染 */
const isTradingMode = computed(() => currentMode.value === 'trading')
/** 是否外盘模式：独立页签，数据由外盘卡片自取，不依赖首页聚合数据 */
const isOverseasMode = computed(() => currentMode.value === 'overseas')
/** 外盘卡片实例（顶部刷新按钮联动其内部刷新） */
const overseasCardRef = ref<{ refresh: () => void } | null>(null)

/** 加载状态 */
const loading = ref(true)
/** 加载失败提示 */
const error = ref('')
/** 首页聚合数据 */
const overview = ref<HomeOverview>({
  pendingPlans: [],
  holdings: { count: 0, totalMarketValue: 0, totalPnl: 0, totalPnlRatio: 0, frozenCount: 0, list: [], directions: [] },
  sourceRatios: { selfSelectRatio: 0, channelRatio: 0, sourceStats: [] },
  watchStocks: [],
  riskStocks: [],
})
/** 热点快照（chart.today / week / month；无快照时各卡片回退静态数据） */
const snapshotChart = ref<HotspotsChartBundle | null>(null)
/** 风向卡实例（刷新按钮联动其内部 load） */
const breadthCardRef = ref<InstanceType<typeof MarketBreadthCard> | null>(null)
/** 首页卡片展示顺序（id 数组，来自首页配置） */
const orderedIds = ref<string[]>(HOME_CARD_DEFAULT_ORDER)
/** 首页卡片启停集合（启用的 id 数组，来自首页配置） */
const homeEnabled = ref<string[]>([])
/** 是否已读取到启停配置（未配置时视为全部启用，兼容旧数据） */
const homeEnabledLoaded = ref(false)

/** 卡片是否启用：未配置启停时默认全部启用 */
function isHomeCardEnabled(id: string) {
  return !homeEnabledLoaded.value || homeEnabled.value.includes(id)
}

/** 每张卡片需要透传的 props（按卡片 id 构建；自身拉取或无 props 的传空对象） */
function propsFor(id: string): Record<string, unknown> {
  switch (id) {
    case 'pendingPlans':
      return { plans: overview.value.pendingPlans }
    case 'stopLossRisk':
      return { riskStocks: overview.value.riskStocks }
    case 'hotspotToday':
      return { chart: snapshotChart.value }
    case 'weekAnalysis':
      return { chart: snapshotChart.value }
    case 'sourceRatio':
      return { ratios: overview.value.sourceRatios }
    case 'watchStocks':
      return { stocks: overview.value.watchStocks }
    case 'directionUp':
      return { direction: '看涨', stocks: overview.value.holdings.directions }
    case 'directionDown':
      return { direction: '看跌', stocks: overview.value.holdings.directions }
    case 'sectorBull':
      return { direction: '看涨' }
    case 'sectorBear':
      return { direction: '看跌' }
    case 'holdingsChange':
      return { holdings: overview.value.holdings.list }
    default:
      // marketBreadth / monthSectorPlan 等自取数据的卡片无需外部 props
      return {}
  }
}

/** 待渲染卡片（附带对应 props） */
interface HomeCardItem {
  id: string
  component: Component
  props: Record<string, unknown>
}

/** 按卡片 id 构建 HomeCardItem（id 必须存在于组件目录） */
function buildCardItem(id: string): HomeCardItem {
  return { id, component: HOME_CARD_COMPONENT_MAP[id], props: propsFor(id) }
}

/* ===== 交易日模式静态布局（信号区 → 止损行 → 主区 → 次区 → 周·月速览） ===== */
const tradingSignalCards = computed<HomeCardItem[]>(() =>
  HOME_MODE_TRADING_ORDER.slice(0, 3).map(buildCardItem),
)
const tradingRiskCard = computed<HomeCardItem>(() => buildCardItem('stopLossRisk'))
const tradingMainCards = computed<HomeCardItem[]>(() =>
  ['holdingsChange', 'directionUp'].map(buildCardItem),
)
const tradingSecondCards = computed<HomeCardItem[]>(() =>
  ['hotspotToday', 'directionDown'].map(buildCardItem),
)
/** 周·月速览折叠条内嵌卡片（周分析/本月板块计划/备忘录） */
const digestCards = computed<HomeCardItem[]>(() => HOME_DIGEST_CARD_IDS.map(buildCardItem))

/** 渲染段：featured=首批普通卡 3 列；rowGroup=行组独占整行；waterfall=普通卡 2 列瀑布流 */
type HomeRenderSegment =
  | { type: 'featured'; cards: HomeCardItem[] }
  | { type: 'rowGroup'; card: HomeCardItem }
  | { type: 'waterfall'; cards: HomeCardItem[] }

/** 按配置顺序解析待渲染卡片（附带对应 props；停用的卡片不渲染） */
const orderedCards = computed<HomeCardItem[]>(() =>
  orderedIds.value
    .map((id) => ({ id, component: HOME_CARD_COMPONENT_MAP[id], props: propsFor(id) }))
    .filter((c): c is HomeCardItem => !!c.component && isHomeCardEnabled(c.id)),
)

/**
 * 按卡片顺序线性切分渲染段：
 * - 连续普通卡的首批（首个行组之前）攒满 3 张产出 featured 三列段；不足 3 张遇行组则落 waterfall；
 * - 行组卡结束当前缓冲，独占整行插入 rowGroup 段；
 * - 其余普通卡按相邻关系归入 waterfall 段（行组前后各自成段，不跨段填充）。
 */
const renderSegments = computed<HomeRenderSegment[]>(() => {
  const segments: HomeRenderSegment[] = []
  let buffer: HomeCardItem[] = []
  /** featured 段是否已产出（仅允许首批产出一次） */
  let featuredDone = false

  /** 冲刷缓冲的普通卡：首批 ≥3 张取前 3 进 featured，其余/不足者进 waterfall */
  function flushBuffer() {
    if (!buffer.length) return
    if (!featuredDone && buffer.length >= 3) {
      segments.push({ type: 'featured', cards: buffer.slice(0, 3) })
      buffer = buffer.slice(3)
    }
    if (buffer.length) segments.push({ type: 'waterfall', cards: buffer })
    buffer = []
    featuredDone = true
  }

  for (const card of orderedCards.value) {
    if (isHomeRowGroup(card.id)) {
      flushBuffer()
      segments.push({ type: 'rowGroup', card })
    } else {
      buffer.push(card)
    }
  }
  flushBuffer()
  return segments
})

/** 采用回调 ref 捕获风向卡实例（其余卡片实例忽略） */
function handleCardRef(id: string, el: any) {
  if (id === 'marketBreadth') breadthCardRef.value = el
}

/** 并行拉取首页聚合 + 热点快照 + 首页卡片顺序配置（风向卡内部自取 breadth 接口） */
async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const [overviewRes, snapshotRes, orderRes, enabledRes] = await Promise.all([
      getHomeOverview(),
      getHotspotSnapshot(),
      getSysConfigByKey(HOME_CARD_CONFIG_KEY),
      getSysConfigByKey(HOME_CARD_ENABLED_CONFIG_KEY),
    ])
    if (overviewRes.code === 0 && overviewRes.data) {
      overview.value = overviewRes.data
    } else {
      // 后端返回业务错误（如 code=5000）时展示提示，避免页面静默显示空数据
      error.value = overviewRes.message || '首页数据加载失败'
    }
    if (snapshotRes.code === 0 && snapshotRes.data?.chart) {
      snapshotChart.value = snapshotRes.data.chart
    }
    // 已配置首页卡片顺序时使用；缺失/异常回退默认顺序
    if (orderRes.code === 0 && orderRes.data?.configValue) {
      try {
        const parsed = JSON.parse(orderRes.data.configValue)
        if (Array.isArray(parsed)) orderedIds.value = normalizeHomeOrder(parsed)
      } catch {
        // 配置值非合法 JSON 时忽略，沿用默认顺序
      }
    }
    // 已配置首页卡片启停时使用；缺失/异常视为全部启用（兼容旧数据）；空数组=全部停用
    if (enabledRes.code === 0 && enabledRes.data?.configValue) {
      try {
        const parsed = JSON.parse(enabledRes.data.configValue)
        if (Array.isArray(parsed)) homeEnabled.value = normalizeHomeEnabled(parsed)
        homeEnabledLoaded.value = true
      } catch {
        // 配置值非合法 JSON 时忽略，沿用全部启用
      }
    } else {
      homeEnabledLoaded.value = false
      homeEnabled.value = []
    }
  } catch (e: any) {
    error.value = e?.message || '首页数据加载失败'
  } finally {
    loading.value = false
  }
}

/** 手动刷新：外盘页签刷新外盘卡片；其余模式重载聚合数据 + 风向卡 */
async function refresh() {
  if (isOverseasMode.value) {
    overseasCardRef.value?.refresh()
    return
  }
  await loadData()
  breadthCardRef.value?.refresh()
}

onMounted(loadData)
</script>

<style scoped>
.home-page {
  padding: 0 8px;
}

.home-page__alert {
  margin-bottom: 8px;
}

.home-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

/* 前 3 张：3 列等宽并排一行 */
.home-featured {
  display: grid;
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
  grid-template-columns: 1fr 1fr 1fr;
}

/* 行组：独占整行（内部卡片自行分列），与上下区块保持 8px 间距 */
.home-row-group {
  margin-bottom: 8px;
}

.home-row-group:last-child {
  margin-bottom: 0;
}

/* 交易日模式主区：持仓盈亏榜（2/3）+ 战法方向看涨（1/3） */
.home-trading-main {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
}

/* 交易日模式次区：热点风向 · 今天 + 战法方向看跌 各占一半 */
.home-trading-second {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
}

/* 其余：2 列瀑布流（CSS 多列，卡片高度自适应，自上而下填充） */
.home-waterfall {
  column-count: 2;
  column-gap: 8px;
}

.home-waterfall__item {
  break-inside: avoid;
  margin-bottom: 8px;
}

/* 小屏折叠为单列 */
@media (max-width: 1200px) {
  .home-featured {
    grid-template-columns: 1fr;
  }
  .home-waterfall {
    column-count: 1;
  }
  .home-trading-main,
  .home-trading-second {
    grid-template-columns: 1fr;
  }
}
</style>