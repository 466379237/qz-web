<!--
 * 首页-本月热点模块
 * 本月涨幅前10板块列表（累计涨跌幅，条状展示）
-->
<template>
  <BaseCard title="本月热点" body-padding="16px">
    <template #header>
      <el-button link type="primary" class="action-link" @click="goHotspots">查看全部</el-button>
    </template>

    <p class="hotspot-meta">{{ periodData.rankMetric }} · 数据拉取于 {{ fetchedAt }}</p>

    <div v-if="rows.length" class="month-list">
      <div v-for="(row, idx) in rows" :key="row.name" class="month-item">
        <span class="month-item__rank" :class="`rank-${idx + 1}`">{{ idx + 1 }}</span>
        <span class="month-item__name">{{ row.name }}</span>
        <div class="month-item__bar">
          <div
            class="month-item__bar-fill"
            :class="row.value >= 0 ? 'bar-up' : 'bar-down'"
            :style="{ width: barWidth(row.value) }"
          />
        </div>
        <span class="month-item__value" :class="row.value >= 0 ? 'pct-up' : 'pct-down'">
          {{ formatPct(row.value) }}
        </span>
      </div>
    </div>
    <el-empty v-else description="暂无本月板块数据" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'MonthHotspotsCard' })

import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { BaseCard } from '@/components/base'
import { getPeriodChartData, hotspotsChartData, type HotspotsChartBundle } from '@/views/investment/hotspotsChartData'

const props = defineProps<{
  /** 服务端热点快照（chart.month 优先；无则回退静态数据） */
  chart: HotspotsChartBundle | null
}>()

const router = useRouter()

/** 本月周期数据：服务端快照优先，回退静态 TS */
const periodData = computed(() => props.chart?.month || getPeriodChartData('month'))

const fetchedAt = computed(() => props.chart?.fetchedAt || hotspotsChartData.fetchedAt)

/** 板块名与累计涨跌幅组合 */
const rows = computed(() => {
  const data = periodData.value
  const names = data.topNames || []
  const values = data.series[0]?.changePct ?? []
  return names.map((name: string, idx: number) => ({
    name,
    value: Number(values[idx] ?? 0),
  }))
})

/** 涨跌幅转百分比文案 */
function formatPct(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

/** 条形宽度：按涨幅归一化到 10%~100%（以最大绝对值为基准） */
function barWidth(value: number): string {
  const maxAbs = Math.max(...rows.value.map(r => Math.abs(r.value)), 1)
  const ratio = Math.abs(value) / maxAbs
  return `${Math.max(10, Math.min(100, ratio * 100))}%`
}

/** 跳转热点风向页 */
function goHotspots() {
  router.push('/investment/hotspots')
}
</script>

<style scoped>
.hotspot-meta {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.month-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.month-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}

.month-item__rank {
  width: 18px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  border-radius: 4px;
  font-size: 11px;
  color: #fff;
  background: var(--border);
  flex-shrink: 0;
}

.month-item__rank.rank-1 {
  background: #e85d4c;
}

.month-item__rank.rank-2 {
  background: #f59e0b;
}

.month-item__rank.rank-3 {
  background: #3b82f6;
}

.month-item__name {
  width: 90px;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.month-item__bar {
  flex: 1;
  height: 10px;
  background: var(--border-light);
  border-radius: 5px;
  overflow: hidden;
}

.month-item__bar-fill {
  height: 100%;
  border-radius: 5px;
}

.bar-up {
  background: #e85d4c;
}

.bar-down {
  background: #10b981;
}

.month-item__value {
  width: 72px;
  text-align: right;
  flex-shrink: 0;
  font-weight: 500;
}

.pct-up {
  color: #e85d4c;
}

.pct-down {
  color: #10b981;
}
</style>
