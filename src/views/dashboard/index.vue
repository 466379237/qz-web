<!--
 * 持仓看板模块
 * 数据来自 /dashboard/summary 和 /holdings
-->
<template>
  <div v-if="!loading">
    <!-- 统计卡片：从 holdings 汇总财务指标 -->
    <div class="stats-grid">
      <StatCard title="总市值" :value="formatMoney(financialMetrics.totalMarketValue)" change="实时市值" :loading="loading" />
      <StatCard title="总成本" :value="formatMoney(financialMetrics.totalCost)" change="累计投入" :loading="loading" />
      <StatCard
        title="总盈亏"
        :value="financialMetrics.totalPnl >= 0 ? '+' + formatMoney(financialMetrics.totalPnl) : formatMoney(financialMetrics.totalPnl)"
        :change="formatPercent(financialMetrics.pnlRatio)"
        :change-type="financialMetrics.totalPnl >= 0 ? 'up' : 'down'"
        :loading="loading"
      />
      <StatCard
        title="持仓数量"
        :value="holdings.length"
        :change="dangerCount > 0 ? `${dangerCount} 只危险` : '全部安全'"
        :change-type="dangerCount > 0 ? 'down' : 'up'"
        :loading="loading"
      />
    </div>

    <!-- 操作栏 -->
    <div class="action-bar">
      <el-button type="primary" :loading="refreshing" @click="handleRefresh">
        <el-icon><Refresh /></el-icon>
        刷新数据
      </el-button>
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
import { syncStockPrices } from '@/api/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import { Refresh } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'

const router = useRouter()

// ---------- 持仓相关 ----------
const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings || [])

/* 从持仓数据汇总财务指标：总市值、总成本、总盈亏、盈亏率 */
const financialMetrics = computed(() => {
  const list = holdings.value
  if (!list.length) return { totalMarketValue: 0, totalCost: 0, totalPnl: 0, pnlRatio: 0 }
  const totalMarketValue = list.reduce((s, i) => s + i.marketValue, 0)
  const totalCost = list.reduce((s, i) => s + i.totalCost, 0)
  const totalPnl = list.reduce((s, i) => s + i.unrealizedPnl, 0)
  const pnlRatio = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0
  return { totalMarketValue, totalCost, totalPnl, pnlRatio }
})

/** 危险股票数量 */
const dangerCount = computed(() => {
  return holdings.value.filter(h => h.dangerLevel === 'danger' || h.dangerLevel === 'warning').length
})

const refreshing = ref(false)

/** 刷新数据：先同步价格并重算持股状态，再重新拉取前端数据 */
async function handleRefresh() {
  refreshing.value = true
  try {
    await syncStockPrices()
    await refreshHoldings()
  } catch {
    // 同步失败不影响展示
  } finally {
    refreshing.value = false
  }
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
  router.push({ name: 'HoldingDetail', params: { stockCode } })
}
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}

.action-bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 12px;
}
</style>
