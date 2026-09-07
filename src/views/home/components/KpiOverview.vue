<!--
 * 首页顶部 KPI 统计条
 * 展示：持有只数 / 总市值 / 总盈亏（A股红涨绿跌）/ 今日待办数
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
      <div class="kpi-item__label">今日待办</div>
      <div class="kpi-item__value" :class="{ 'kpi-item__value--today': todayPlanCount > 0 }">
        {{ todayPlanCount }}<span class="kpi-item__unit"> 项</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'KpiOverview' })

import { computed } from 'vue'
import { formatMoney, formatPercent } from '@/utils/format'
import type { HomeHoldings, WeeklyPlan } from '@/types'

const props = defineProps<{
  /** 持有中汇总 */
  holdings: HomeHoldings
  /** 待办计划（用于统计今日到期数） */
  plans: WeeklyPlan[]
}>()

/** A股着色：盈利/上涨用红色，亏损/下跌用绿色 */
const pnlClass = computed(() => {
  if (props.holdings.totalPnl > 0) return 'pnl-up'
  if (props.holdings.totalPnl < 0) return 'pnl-down'
  return ''
})

/** planDate 归一化为本地 YYYY-MM-DD（date 列可能返回 Date 对象或 ISO 串） */
function normalizeDate(v: unknown): string {
  if (!v) return ''
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`
  }
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  if (isNaN(d.getTime())) return s
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 今日到期待办数（planDate == 今天） */
const todayPlanCount = computed(() => {
  const today = normalizeDate(new Date())
  return props.plans.filter((p) => normalizeDate(p.planDate) === today).length
})
</script>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}

.kpi-item {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 8px 10px;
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

/* 今日待办 >0 时红色警示（提醒今日需处理） */
.kpi-item__value--today {
  color: var(--danger);
}
</style>
