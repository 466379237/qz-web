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
      <div class="asset__k">
        累计收益
        <el-tooltip :content="TRAINING_PNL_HINTS.cum" placement="top">
          <span class="asset__help">?</span>
        </el-tooltip>
      </div>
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
      <div class="asset__k">
        浮动盈亏
        <el-tooltip :content="TRAINING_PNL_HINTS.floatPnl" placement="top">
          <span class="asset__help">?</span>
        </el-tooltip>
      </div>
      <div class="asset__v" :class="floatPnl >= 0 ? 'up' : 'down'">{{ signed(floatPnl) }}</div>
    </div>
    <div class="asset">
      <div class="asset__k">可卖 / 条件单占用</div>
      <div class="asset__v">
        {{ maxSellable }}
        <small>股 / 占用 {{ session.reservedPosition }} 股</small>
      </div>
    </div>
    <p class="asset-bar__note">{{ TRAINING_PNL_HINTS.summary }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TrainingSession, TrainingStats } from '@/types'
import { TRAINING_PNL_HINTS } from '@/constants/training'

defineOptions({ name: 'TrainingAssetBar' })

const props = defineProps<{
  session: TrainingSession
  stats: TrainingStats
}>()

const maxSellable = computed(() =>
  Math.max(0, props.session.availablePosition - props.session.reservedPosition),
)

/** 浮动盈亏：累计收益 − 已实现盈亏，与结束弹窗/统计卡同源，避免分位差异 */
const floatPnl = computed(() =>
  props.session.position > 0
    ? Number((props.stats.cum - props.stats.realizedPnl).toFixed(2))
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
.asset__help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-left: 2px;
  border: 1px solid var(--border);
  border-radius: 50%;
  font-size: 10px;
  line-height: 1;
  color: var(--text-secondary);
  cursor: help;
}
.asset-bar__note {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 11px;
  line-height: 1.7;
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
