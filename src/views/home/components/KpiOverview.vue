<!--
 * 首页顶部 KPI 统计条
 * 展示：持有只数 / 总市值 / 总盈亏（A股红涨绿跌）/ 冻结只数（冻结股票，点击跳转持仓看板）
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
    <div class="kpi-item" :class="{ 'kpi-item--clickable': holdings.frozenCount > 0 }" @click="goDashboard">
      <div class="kpi-item__label">冻结</div>
      <div class="kpi-item__value" :class="{ 'kpi-item__value--today': holdings.frozenCount > 0 }">
        {{ holdings.frozenCount }}<span class="kpi-item__unit"> 只</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'KpiOverview' })

import { computed } from 'vue'
import { formatMoney, formatPercent } from '@/utils/format'
import { useRouter } from 'vue-router'
import type { HomeHoldings } from '@/types'

const props = defineProps<{
  /** 持有中汇总 */
  holdings: HomeHoldings
}>()

const router = useRouter()

/** 有冻结股票时跳转持仓看板，查看冻结持仓明细 */
function goDashboard() {
  if (props.holdings.frozenCount > 0) router.push('/dashboard')
}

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
  /* 4 项：持有只数/总市值/总盈亏/冻结只数 */
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}

/* 小屏下 4 列过挤，回退为 2 列 */
@media (max-width: 768px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.kpi-item {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 8px 10px;
}

/* 冻结股票 >0 时可点击查看 */
.kpi-item--clickable {
  cursor: pointer;
}

.kpi-item--clickable:hover {
  border-color: var(--danger);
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
  color: var(--rise);
}

.pnl-down {
  color: var(--fall);
}

/* 冻结只数 >0 时红色警示（提醒存在冻结持仓） */
.kpi-item__value--today {
  color: var(--danger);
}
</style>
