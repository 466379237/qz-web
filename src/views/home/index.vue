<!--
 * 系统首页（可配置顺序 · 前3列3栏 + 其余2列瀑布流）
 * 顶部 KPI 统计条固定置顶；其余卡片按 settings/common「首页配置」中的顺序动态渲染。
 * 布局：前 3 张卡片 3 列并排一行（home-featured），第 4 张起进入 2 列瀑布流（home-waterfall）。
 * 顺序来源：sys_configs.house_card_order（getSysConfigByKey），缺省/异常回退默认顺序。
 * 数据来源：GET /api/v1/home/overview（聚合，含 riskStocks）
 *          + GET /api/v1/investment/hotspots/snapshot（热点快照）
 *          + GET /api/v1/investment/market/breadth（大盘广度，风向卡自取）
-->
<template>
  <div class="home-page">
    <div v-if="loading" style="padding: 40px; text-align: center;">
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
        <span class="home-toolbar__hint">前 3 张 3 列展示，其余 2 列瀑布流（顺序可在「设置 → 首页配置」调整）</span>
        <el-button size="small" :loading="loading" @click="refresh">刷新</el-button>
      </div>

      <!-- 顶部 KPI 统计条（固定置顶） -->
      <KpiOverview :holdings="overview.holdings" />

      <!-- 按配置顺序线性分段：featured（首批普通卡 3 列）/ rowGroup（行组独占整行）/ waterfall（普通卡 2 列瀑布流） -->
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
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HomePage' })

import { ref, computed, onMounted } from 'vue'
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
  isHomeRowGroup,
  normalizeHomeOrder,
  normalizeHomeEnabled,
} from '@/constants/homeConfig'
import KpiOverview from './components/KpiOverview.vue'
import type MarketBreadthCard from './components/MarketBreadthCard.vue'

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

/** 手动刷新：聚合数据 + 风向卡一并重载 */
async function refresh() {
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

.home-toolbar__hint {
  font-size: 13px;
  color: var(--text-secondary);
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
}
</style>