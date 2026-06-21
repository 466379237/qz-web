<!--
 * 持仓看板模块
 * 数据来自 /dashboard/summary 和 /holdings
-->
<template>
  <div v-if="!loading">
    <!-- 统计卡片 -->
    <div class="stats-grid">
      <StatCard title="持仓数量" :value="summary?.holdingCount ?? 0" :loading="loading" />
      <StatCard title="今日交易" :value="summary?.todayTradeCount ?? 0" :loading="loading" />
      <StatCard title="活跃信号" :value="summary?.activeSignalCount ?? 0" :loading="loading" />
      <StatCard title="关注数量" :value="summary?.watchlistCount ?? 0" :loading="loading" />
    </div>

    <!-- 图表区 -->
    <div style="display: flex; gap: 16px; margin-bottom: 20px;">
      <el-card style="flex: 1;" shadow="never">
        <template #header><span style="font-size: 14px; font-weight: 500;">持仓市值分布</span></template>
        <v-chart v-if="chartData.length" :option="chartOption" style="height: 240px;" autoresize />
        <el-empty v-else description="暂无持仓数据" />
      </el-card>
    </div>

    <!-- 持仓明细 -->
    <el-card shadow="never">
      <template #header>
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span style="font-size: 14px; font-weight: 500;">持仓明细</span>
        </div>
      </template>
      <HoldingTable :holdings="holdings" />
    </el-card>
  </div>
  <div v-else style="padding: 40px; text-align: center;">
    <el-skeleton :rows="5" animated />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useHoldingStore } from '@/stores/holding'
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'
import VChart from 'vue-echarts'
import 'echarts'

const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings)

const chartData = computed(() =>
  holdings.value.map(h => ({ name: h.stockName, value: h.marketValue }))
)

const chartOption = computed(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
  series: [{
    type: 'pie',
    radius: ['40%', '70%'],
    center: ['50%', '50%'],
    data: chartData.value,
    label: { show: true, formatter: '{b}\n{d}%' },
    itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
    color: ['#378add', '#1d9e75', '#ba7517', '#e24b4a', '#7c3aed', '#06b6d4', '#f59e0b'],
  }],
}))

onMounted(async () => {
  await Promise.all([holdingStore.fetchSummary(), holdingStore.fetchHoldings()])
  loading.value = false
})
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}
</style>
