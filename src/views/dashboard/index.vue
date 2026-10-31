<!--
 * 持仓看板模块
 * 数据来自 /holdings 和 /holdings/source-stats
 * 统计卡片按股票来源（自选/北向大师/乘风而上/早盘之星）展示：
 *   - 主数字：累计盈亏（本轮未实现盈亏 + 历史已结束轮盈亏）
 *   - hover tooltip：本轮/历史分项明细
-->
<template>
  <div v-if="!loading">
    <!-- 统计卡片：按股票来源展示「本轮+历史结束轮」累计盈亏 -->
    <div class="stats-grid">
      <StatCard
        v-for="item in sourceStatsList"
        :key="item.stockSource"
        :title="sourceLabelMap[item.stockSource] || item.stockSource"
        :value="`${item.count} 只`"
        :change="`${formatMoney(item.totalPnl)} (${formatPercent(item.totalPnlRatio)})`"
        :change-type="item.totalPnl >= 0 ? 'up' : 'down'"
        :theme-color="sourceColorMap[item.stockSource]"
        :loading="sourceStatsLoading"
        :detail="{
          currentPnl: item.currentPnl,
          currentPnlRatio: calcGroupPnlRatio(item.currentPnl, item.currentCost),
          count: item.count,
          closedPnl: item.closedPnl,
          closedRoundCount: item.closedRoundCount,
        }"
      />
    </div>

    <!-- 持仓明细：使用 BaseCard 卡片模版包裹，分页由 HoldingTable 内部管理 -->
    <BaseCard title="持仓明细">
      <HoldingTable
        :holdings="holdings"
        @refresh="refreshHoldings"
        @detail="handleDetail"
        @do-t="handleDoT"
      />
    </BaseCard>

  </div>
  <div v-else style="padding: 40px; text-align: center;">
    <el-skeleton :rows="5" animated />
  </div>

  <!-- 日内做T 抽屉（看板行操作入口） -->
  <DoTPanelDrawer
    v-model="dotVisible"
    :stock-code="dotStock.code"
    :stock-name="dotStock.name"
    :default-direction="dotDirection"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'Dashboard' })

import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useHoldingStore } from '@/stores/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import { BaseCard } from '@/components/base'
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'
import DoTPanelDrawer from '@/components/do-t/DoTPanelDrawer.vue'
import type { HoldingItem, DoTDirection } from '@/types'

const router = useRouter()

// ---------- 持仓相关 ----------
const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings || [])

/** 来源统计列表（来自后端聚合接口：本轮 + 历史结束轮） */
const sourceStatsList = computed(() => holdingStore.sourceStats || [])
const sourceStatsLoading = computed(() => holdingStore.sourceStatsLoading)

/** 来源标签映射（中文名称） */
const sourceLabelMap: Record<string, string> = {
  SELF_SELECT: '自选',
  NORTH_MASTER: '北向大师',
  RIDE_THE_WIND: '乘风而上',
  MORNING_STAR: '早盘之星',
}

/** 来源主题色映射 */
const sourceColorMap: Record<string, string> = {
  SELF_SELECT: '#409EFF',
  NORTH_MASTER: '#722ED1',
  RIDE_THE_WIND: '#FA8C16',
  MORNING_STAR: '#13C2C2',
}

/** 计算来源组的本轮盈亏率（本轮盈亏 / 本轮总成本 * 100） */
function calcGroupPnlRatio(currentPnl: number, currentCost: number): number {
  return currentCost > 0 ? (currentPnl / currentCost) * 100 : 0
}

onMounted(async () => {
  await Promise.all([
    holdingStore.fetchSummary(),
    holdingStore.fetchHoldings(),
    holdingStore.fetchSourceStats(),
  ])
  loading.value = false
})

/** 刷新持仓数据（同步股价后调用，同步刷新来源统计） */
async function refreshHoldings() {
  await Promise.all([
    holdingStore.fetchSummary(),
    holdingStore.fetchHoldings(),
    holdingStore.fetchSourceStats(),
  ])
}

// ---------- 持仓详情跳转 ----------
/** 跳转到持仓详情页 */
function handleDetail(stockCode: string) {
  router.push({ name: 'HoldingDetail', query: { stockCode } })
}

// ---------- 日内做T 抽屉 ----------
const dotVisible = ref(false)
const dotStock = ref({ code: '', name: '' })
/** 看板入口默认反T（先卖后买）；正T 需资金与可卖底仓，由用户在抽屉内切换 */
const dotDirection = ref<DoTDirection>('SELL_FIRST')

function handleDoT(row: HoldingItem) {
  dotStock.value = { code: row.stockCode, name: row.stockName }
  dotDirection.value = 'SELL_FIRST'
  dotVisible.value = true
}
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}


</style>
