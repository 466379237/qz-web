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
      <StatCard title="今日交易" :value="summary?.todayTradeCount ?? 0" :change="'今日交易笔数'" :loading="loading" />
    </div>

    <!-- 持仓明细 -->
    <div class="table-card">
      <div class="table-header">
        <h3 style="font-size: 14px; font-weight: 500;">持仓明细</h3>
      </div>
      <HoldingTable :holdings="holdings" @refresh="refreshHoldings" @detail="handleDetail" />
      <div class="table-footer">
        <span>显示 1-{{ holdings.length }} / 共 {{ holdings.length }} 条</span>
      </div>
    </div>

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
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'

const router = useRouter()

// ---------- 持仓相关 ----------
const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings)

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
.table-card {
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
}
.table-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}
.table-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-secondary);
}
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
</style>
