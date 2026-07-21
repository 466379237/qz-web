<!--
 * 持仓看板模块
 * 数据来自 /holdings
 * 统计卡片按股票来源（自选/北向大师/乘风而上/早盘之星）展示持仓数量和盈亏情况
-->
<template>
  <div v-if="!loading">
    <!-- 统计卡片：按股票来源分组统计持仓数量 -->
    <div class="stats-grid">
      <StatCard
        title="自选"
        :value="`${sourcePnlStats.SELF_SELECT.count} 只`"
        :change="`${formatMoney(sourcePnlStats.SELF_SELECT.totalPnl)} (${formatPercent(calcGroupPnlRatio(sourcePnlStats.SELF_SELECT.totalPnl, sourcePnlStats.SELF_SELECT.totalCost))})`"
        :change-type="sourcePnlStats.SELF_SELECT.totalPnl >= 0 ? 'up' : 'down'"
        theme-color="#409EFF"
        :loading="loading"
      />
      <StatCard
        title="北向大师"
        :value="`${sourcePnlStats.NORTH_MASTER.count} 只`"
        :change="`${formatMoney(sourcePnlStats.NORTH_MASTER.totalPnl)} (${formatPercent(calcGroupPnlRatio(sourcePnlStats.NORTH_MASTER.totalPnl, sourcePnlStats.NORTH_MASTER.totalCost))})`"
        :change-type="sourcePnlStats.NORTH_MASTER.totalPnl >= 0 ? 'up' : 'down'"
        theme-color="#722ED1"
        :loading="loading"
      />
      <StatCard
        title="乘风而上"
        :value="`${sourcePnlStats.RIDE_THE_WIND.count} 只`"
        :change="`${formatMoney(sourcePnlStats.RIDE_THE_WIND.totalPnl)} (${formatPercent(calcGroupPnlRatio(sourcePnlStats.RIDE_THE_WIND.totalPnl, sourcePnlStats.RIDE_THE_WIND.totalCost))})`"
        :change-type="sourcePnlStats.RIDE_THE_WIND.totalPnl >= 0 ? 'up' : 'down'"
        theme-color="#FA8C16"
        :loading="loading"
      />
      <StatCard
        title="早盘之星"
        :value="`${sourcePnlStats.MORNING_STAR.count} 只`"
        :change="`${formatMoney(sourcePnlStats.MORNING_STAR.totalPnl)} (${formatPercent(calcGroupPnlRatio(sourcePnlStats.MORNING_STAR.totalPnl, sourcePnlStats.MORNING_STAR.totalCost))})`"
        :change-type="sourcePnlStats.MORNING_STAR.totalPnl >= 0 ? 'up' : 'down'"
        theme-color="#13C2C2"
        :loading="loading"
      />
    </div>

    <!-- 持仓明细：使用 BaseCard 卡片模版包裹，分页由 HoldingTable 内部管理 -->
    <BaseCard title="持仓明细">
      <HoldingTable :holdings="holdings" @refresh="refreshHoldings" @detail="handleDetail" />
    </BaseCard>

  </div>
  <div v-else style="padding: 40px; text-align: center;">
    <el-skeleton :rows="5" animated />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useHoldingStore } from '@/stores/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import { BaseCard } from '@/components/base'
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'

const router = useRouter()

// ---------- 持仓相关 ----------
const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings || [])

/** 按股票来源分组统计持仓数量和盈亏 */
const sourcePnlStats = computed(() => {
  const stats: Record<string, { count: number; totalPnl: number; totalCost: number }> = {
    SELF_SELECT: { count: 0, totalPnl: 0, totalCost: 0 },
    NORTH_MASTER: { count: 0, totalPnl: 0, totalCost: 0 },
    RIDE_THE_WIND: { count: 0, totalPnl: 0, totalCost: 0 },
    MORNING_STAR: { count: 0, totalPnl: 0, totalCost: 0 },
  }
  holdings.value.forEach(h => {
    const key = h.stockSource || ''
    if (key in stats) {
      stats[key].count++
      stats[key].totalPnl += h.unrealizedPnl || 0
      stats[key].totalCost += h.totalCost || 0
    }
  })
  return stats
})

/** 计算来源组的加权盈亏率（总盈亏 / 总成本 * 100） */
function calcGroupPnlRatio(totalPnl: number, totalCost: number): number {
  return totalCost > 0 ? (totalPnl / totalCost) * 100 : 0
}

onMounted(async () => {
  await Promise.all([holdingStore.fetchSummary(), holdingStore.fetchHoldings()])
  loading.value = false
})

/** 刷新持仓数据（同步股价后调用） */
async function refreshHoldings() {
  await Promise.all([holdingStore.fetchSummary(), holdingStore.fetchHoldings()])
}

// ---------- 持仓详情跳转 ----------
/** 跳转到持仓详情页 */
function handleDetail(stockCode: string) {
  router.push({ name: 'HoldingDetail', query: { stockCode } })
}
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}


</style>
