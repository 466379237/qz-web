<!--
 * 首页顶部 KPI 统计条
 * 展示：持有只数 / 总市值 / 总盈亏（A股红涨绿跌）/ 待办计划数
-->
<template>
  <div class="kpi-grid">
    <div class="kpi-item">
      <div class="kpi-item__label">持有只数</div>
      <div class="kpi-item__value">{{ holdings.count }}<span class="kpi-item__unit"> 只</span></div>
    </div>
    <div class="kpi-item">
      <div class="kpi-item__label">总市值</div>
      <div class="kpi-item__value">{{ formatMoney(holdings.totalMarketValue) }}</div>
    </div>
    <div class="kpi-item">
      <div class="kpi-item__label">总盈亏</div>
      <div class="kpi-item__value" :class="pnlClass">{{ formatMoney(holdings.totalPnl) }}</div>
      <div class="kpi-item__sub" :class="pnlClass">{{ formatPercent(holdings.totalPnlRatio) }}</div>
    </div>
    <div class="kpi-item">
      <div class="kpi-item__label">待办计划</div>
      <div class="kpi-item__value">{{ pendingCount }}<span class="kpi-item__unit"> 项</span></div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'KpiOverview' })

import { computed } from 'vue'
import { formatMoney, formatPercent } from '@/utils/format'
import type { HomeHoldings } from '@/types'

const props = defineProps<{
  /** 持有中汇总 */
  holdings: HomeHoldings
  /** 待办计划数 */
  pendingCount: number
}>()

/** A股着色：盈利/上涨用红色，亏损/下跌用绿色 */
const pnlClass = computed(() => {
  if (props.holdings.totalPnl > 0) return 'pnl-up'
  if (props.holdings.totalPnl < 0) return 'pnl-down'
  return ''
})
</script>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}

.kpi-item {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 20px;
}

.kpi-item__label {
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.kpi-item__value {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
}

.kpi-item__unit {
  font-size: 13px;
  font-weight: 400;
  color: var(--text-secondary);
}

.kpi-item__sub {
  margin-top: 4px;
  font-size: 12px;
}

.pnl-up {
  color: #e85d4c;
}

.pnl-down {
  color: #10b981;
}
</style>
