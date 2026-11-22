<!--
 * 交易日格子：已揭晓交易日的开高低收、涨跌幅、成交量、均线、收盘后账户快照
 * 新的在前，避免用户每次都要滚到底部
-->
<template>
  <div class="day-grid">
    <div v-for="item in items" :key="item.bar.date" class="day">
      <div class="day__head">
        <span>{{ item.bar.date }}</span>
        <span :class="item.changePct >= 0 ? 'up' : 'down'">
          {{ item.changePct >= 0 ? '+' : '' }}{{ item.changePct.toFixed(2) }}%
        </span>
      </div>
      <div class="day__ohlc">
        <span>开 {{ item.bar.open }}</span>
        <span>高 {{ item.bar.high }}</span>
        <span>低 {{ item.bar.low }}</span>
        <span>收 {{ item.bar.close }}</span>
      </div>
      <div class="day__ma">{{ item.maText }}</div>
      <div class="day__vol">成交量 {{ (item.bar.volume / 1e4).toFixed(2) }} 万股</div>
      <div v-if="item.snapshot" class="day__snap">
        现金 {{ money(item.snapshot.cash) }} · 持仓 {{ item.snapshot.position }} · 可卖 {{ item.snapshot.availablePosition }}
        <br />总资产 {{ money(item.snapshot.equity) }} · 回撤 {{ item.snapshot.drawdown.toFixed(2) }}%
      </div>
    </div>
    <el-empty v-if="!items.length" description="暂无已揭晓交易日" :image-size="50" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TrainingBar, TrainingSnapshotView } from '@/types'

defineOptions({ name: 'TrainingDayGrid' })

const props = defineProps<{
  bars: TrainingBar[]
  leadBars: TrainingBar[]
  snapshots: TrainingSnapshotView[]
}>()

interface DayItem {
  bar: TrainingBar
  changePct: number
  maText: string
  snapshot: TrainingSnapshotView | null
}

const items = computed<DayItem[]>(() => {
  const all = [...props.leadBars, ...props.bars]
  const offset = props.leadBars.length
  const snapshotMap = new Map(props.snapshots.map((item) => [item.tradeDate, item]))

  return props.bars
    .map((bar, index) => {
      const globalIndex = offset + index
      const prevClose = bar.prevClose || bar.open
      const changePct = prevClose > 0 ? ((bar.close - prevClose) / prevClose) * 100 : 0
      const maText = [3, 6, 8]
        .map((period) => {
          if (globalIndex < period - 1) return `MA${period} --`
          let sum = 0
          for (let k = globalIndex - period + 1; k <= globalIndex; k++) sum += all[k].close
          return `MA${period} ${(sum / period).toFixed(2)}`
        })
        .join(' · ')
      return {
        bar,
        changePct,
        maText,
        snapshot: snapshotMap.get(bar.date) || null,
      }
    })
    .reverse()
})

function money(value: number): string {
  return `¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
</script>

<style scoped>
.day-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 8px;
  max-height: 360px;
  overflow: auto;
  padding-right: 2px;
}
.day {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 12px;
  background: var(--el-fill-color-lighter, #fafafa);
}
.day__head {
  display: flex;
  justify-content: space-between;
  font-weight: 600;
  margin-bottom: 4px;
}
.day__ohlc {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 8px;
  font-variant-numeric: tabular-nums;
}
.day__ma,
.day__vol {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-secondary);
}
.day__snap {
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px dashed var(--border);
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-secondary);
}
.up {
  color: var(--el-color-danger);
}
.down {
  color: var(--el-color-success);
}
</style>
