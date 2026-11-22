<!--
 * 资产条：总资产 / 累计收益 / 可用资金 / 持仓市值 / 浮动盈亏 / 可卖·条件单占用
-->
<template>
  <div class="asset-bar">
    <div class="asset">
      <div class="asset__k">总资产</div>
      <div class="asset__v">{{ money(stats.equity) }}</div>
    </div>
    <div class="asset">
      <div class="asset__k">累计收益</div>
      <div class="asset__v" :class="stats.cum >= 0 ? 'up' : 'down'">
        {{ signed(stats.cum) }}
        <small>{{ stats.retPct >= 0 ? '+' : '' }}{{ stats.retPct.toFixed(2) }}%</small>
      </div>
    </div>
    <div class="asset">
      <div class="asset__k">可用资金</div>
      <div class="asset__v">{{ money(session.cash) }}</div>
    </div>
    <div class="asset">
      <div class="asset__k">持仓市值</div>
      <div class="asset__v">{{ money(stats.marketValue) }}</div>
    </div>
    <div class="asset">
      <div class="asset__k">浮动盈亏</div>
      <div class="asset__v" :class="floatPnl >= 0 ? 'up' : 'down'">{{ signed(floatPnl) }}</div>
    </div>
    <div class="asset">
      <div class="asset__k">可卖 / 条件单占用</div>
      <div class="asset__v">
        {{ maxSellable }}
        <small>股 / 占用 {{ session.reservedPosition }} 股</small>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TrainingSession, TrainingStats } from '@/types'

defineOptions({ name: 'TrainingAssetBar' })

const props = defineProps<{
  session: TrainingSession
  stats: TrainingStats
  /** 当前交易日收盘价（算浮动盈亏） */
  close: number
}>()

const maxSellable = computed(() =>
  Math.max(0, props.session.availablePosition - props.session.reservedPosition),
)

/** 浮动盈亏：仅持仓时有意义，成本已含买入费用 */
const floatPnl = computed(() =>
  props.session.position > 0
    ? (props.close - props.session.avgCost) * props.session.position
    : 0,
)

function money(value: number): string {
  return `¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function signed(value: number): string {
  const prefix = value > 0 ? '+' : ''
  return `${prefix}¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
</script>

<style scoped>
.asset-bar {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}
.asset {
  background: var(--header, #fff);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 12px;
}
.asset__k {
  font-size: 12px;
  color: var(--text-secondary);
}
.asset__v {
  margin-top: 2px;
  font-size: 16px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.asset__v small {
  margin-left: 4px;
  font-size: 11px;
  font-weight: 400;
  color: var(--text-secondary);
}
.up {
  color: var(--el-color-danger);
}
.down {
  color: var(--el-color-success);
}
@media (max-width: 1200px) {
  .asset-bar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .asset-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
