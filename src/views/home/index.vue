<!--
 * 系统首页
 * 统一展示各业务模块关键信息：待办计划 / 热点风向（今天·周分析·本月）/
 * 哪些股票需要关注 / 持有中 / 自选·渠道商占比
 * 数据来源：GET /api/v1/home/overview（聚合）+ GET /api/v1/investment/hotspots/snapshot（热点快照）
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
        <span class="home-toolbar__hint">各业务模块关键信息统一展示</span>
        <el-button size="small" :loading="loading" @click="refresh">刷新</el-button>
      </div>

      <!-- 顶部 KPI 统计条 -->
      <KpiOverview :holdings="overview.holdings" :pending-count="overview.pendingPlans.length" />

      <!-- 模块卡片栅格：左列待办/占比/关注，右列热点/周分析/本月/持有 -->
      <div class="home-grid">
        <div class="home-grid__left">
          <PendingPlansCard :plans="overview.pendingPlans" />
          <SourceRatioCard :ratios="overview.sourceRatios" />
          <WatchStocksCard :stocks="overview.watchStocks" />
        </div>
        <div class="home-grid__right">
          <HotspotTodayCard :chart="snapshotChart" />
          <WeekAnalysisCard :chart="snapshotChart" />
          <MonthHotspotsCard :chart="snapshotChart" />
          <MonthSectorPlanCard />
          <HoldingCard :holdings="overview.holdings" />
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
import PendingPlansCard from './components/PendingPlansCard.vue'
import SourceRatioCard from './components/SourceRatioCard.vue'
import WatchStocksCard from './components/WatchStocksCard.vue'
import HotspotTodayCard from './components/HotspotTodayCard.vue'
import WeekAnalysisCard from './components/WeekAnalysisCard.vue'
import MonthHotspotsCard from './components/MonthHotspotsCard.vue'
import MonthSectorPlanCard from './components/MonthSectorPlanCard.vue'
import HoldingCard from './components/HoldingCard.vue'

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
})
/** 热点快照（chart.today / week / month；无快照时各卡片回退静态数据） */
const snapshotChart = ref<HotspotsChartBundle | null>(null)

/** 并行拉取首页聚合 + 热点快照 */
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

/** 手动刷新 */
async function refresh() {
  await loadData()
}

onMounted(loadData)
</script>

<style scoped>
.home-page {
  padding: 0 16px;
}

.home-page__alert {
  margin-bottom: 16px;
}

.home-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.home-toolbar__hint {
  font-size: 13px;
  color: var(--text-secondary);
}

.home-grid {
  display: grid;
  grid-template-columns: 5fr 9fr;
  gap: 16px;
  align-items: start;
}

.home-grid__left,
.home-grid__right {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* 小屏降为单列 */
@media (max-width: 1200px) {
  .home-grid {
    grid-template-columns: 1fr;
  }
}
</style>
