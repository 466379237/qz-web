<!--
 * 系统首页（版本 A · 平铺全览型）
 * 信息优先级：① 大盘风向 → ② 待办事件 → ③ 临近止损风险（L1 三栏等宽）
 * L2 两栏：热点风向·今天 / 周分析；L3 两栏：来源占比 / 关注股票+本月板块计划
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
        <span class="home-toolbar__hint">风向 · 待办 · 临近止损 —— 按决策优先级展示</span>
        <el-button size="small" :loading="loading" @click="refresh">刷新</el-button>
      </div>

      <!-- 顶部 KPI 统计条（含今日待办数） -->
      <KpiOverview :holdings="overview.holdings" :plans="overview.pendingPlans" />

      <!-- L1 三栏等宽：风向 | 待办 | 临近止损（DOM 顺序即优先级） -->
      <div class="home-l1">
        <MarketBreadthCard ref="breadthCardRef" />
        <PendingPlansCard :plans="overview.pendingPlans" />
        <StopLossRiskCard :risk-stocks="overview.riskStocks" />
      </div>

      <!-- L2 两栏：热点风向·今天 | 周分析 -->
      <div class="home-l2">
        <HotspotTodayCard :chart="snapshotChart" />
        <WeekAnalysisCard :chart="snapshotChart" />
      </div>

      <!-- L3 两栏：来源占比 | 关注股票+本月板块计划（右列上下叠） -->
      <div class="home-l3">
        <SourceRatioCard :ratios="overview.sourceRatios" />
        <div class="home-l3__stack">
          <WatchStocksCard :stocks="overview.watchStocks" />
          <MonthSectorPlanCard />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'HomePage' })

import { ref, onMounted } from 'vue'
import { getHomeOverview } from '@/api/home'
import { getHotspotSnapshot } from '@/api/hotspot'
import type { HomeOverview } from '@/types'
import type { HotspotsChartBundle } from '@/views/investment/hotspotsChartData'
import KpiOverview from './components/KpiOverview.vue'
import MarketBreadthCard from './components/MarketBreadthCard.vue'
import PendingPlansCard from './components/PendingPlansCard.vue'
import StopLossRiskCard from './components/StopLossRiskCard.vue'
import SourceRatioCard from './components/SourceRatioCard.vue'
import WatchStocksCard from './components/WatchStocksCard.vue'
import HotspotTodayCard from './components/HotspotTodayCard.vue'
import WeekAnalysisCard from './components/WeekAnalysisCard.vue'
import MonthSectorPlanCard from './components/MonthSectorPlanCard.vue'

/** 加载状态 */
const loading = ref(true)
/** 加载失败提示 */
const error = ref('')
/** 首页聚合数据 */
const overview = ref<HomeOverview>({
  pendingPlans: [],
  holdings: { count: 0, totalMarketValue: 0, totalPnl: 0, totalPnlRatio: 0, list: [] },
  sourceRatios: { selfSelectRatio: 0, channelRatio: 0, sourceStats: [] },
  watchStocks: [],
  riskStocks: [],
})
/** 热点快照（chart.today / week / month；无快照时各卡片回退静态数据） */
const snapshotChart = ref<HotspotsChartBundle | null>(null)
/** 风向卡实例（刷新按钮联动其内部 load） */
const breadthCardRef = ref<InstanceType<typeof MarketBreadthCard> | null>(null)

/** 并行拉取首页聚合 + 热点快照（风向卡内部自取 breadth 接口） */
async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const [overviewRes, snapshotRes] = await Promise.all([
      getHomeOverview(),
      getHotspotSnapshot(),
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

/* L1 三栏等宽（风向/待办/风险）；L2/L3 两栏 */
.home-l1,
.home-l2,
.home-l3 {
  display: grid;
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
}

.home-l1 {
  grid-template-columns: 1fr 1fr 1fr;
}

.home-l2,
.home-l3 {
  grid-template-columns: 1fr 1fr;
}

.home-l3__stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

/* 小屏降为单列（DOM 顺序即优先级顺序） */
@media (max-width: 1200px) {
  .home-l1,
  .home-l2,
  .home-l3 {
    grid-template-columns: 1fr;
  }
}
</style>
