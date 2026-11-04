<!--
 * 统一列表统计条（做T 记录 + 监听股票）
 * 记录侧：待回买 / 待回卖 / 已完成 / 已结束 / 未挂条件单 / 区间净收益
 * 监听侧：监控中 / 已过期（统一「已过期」含记录 EXPIRED 与监听过期）
 * 口径：由后端 /do-t/stats 按同一组筛选计算；统计条忽略类型/状态筛选（始终展示两类合计）。
-->
<template>
  <div v-loading="loading" class="dot-stats">
    <div v-for="item in items" :key="item.key" class="dot-stats__item">
      <span class="dot-stats__label">{{ item.label }}</span>
      <span class="dot-stats__value" :class="item.valueClass">{{ item.value }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTStatsBar' })

import { computed } from 'vue'
import { formatMoney } from '@/utils/format'
import { profitClass } from '@/utils/doT'
import type { DoTStats } from '@/types/doT'

const props = withDefaults(defineProps<{
  stats?: DoTStats | null
  loading?: boolean
}>(), { stats: null, loading: false })

interface StatItem {
  key: string
  label: string
  value: string
  valueClass: string
}

/** 记录侧计数统一按「笔」展示，与列表聚合后的笔数口径一致 */
function recordCount(value: number | undefined): string {
  return value == null ? '-' : `${value} 笔`
}

/** 统计项：净收益按红涨绿跌着色，记录侧计数按笔、监听取只 */
const items = computed<StatItem[]>(() => {
  const stats = props.stats
  return [
    { key: 'pendingBuy', label: '待回买（反T）', value: recordCount(stats?.pendingBuy), valueClass: '' },
    { key: 'pendingSell', label: '待回卖（正T）', value: recordCount(stats?.pendingSell), valueClass: '' },
    { key: 'monitoring', label: '监控中', value: stats?.monitoring == null ? '-' : `${stats.monitoring} 只`, valueClass: '' },
    { key: 'closed', label: '已完成', value: recordCount(stats?.closed), valueClass: '' },
    { key: 'abandoned', label: '已结束', value: recordCount(stats?.abandoned), valueClass: '' },
    { key: 'expired', label: '已过期', value: String(stats?.expired ?? '-'), valueClass: '' },
    { key: 'noConditionOrder', label: '未挂条件单', value: recordCount(stats?.noConditionOrder), valueClass: '' },
    {
      key: 'netProfit',
      label: '区间净收益',
      value: stats ? formatMoney(stats.netProfit) : '-',
      valueClass: profitClass(stats?.netProfit),
    },
  ]
})
</script>

<style scoped>
.dot-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: 4px;
}

.dot-stats__item {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 120px;
}

.dot-stats__label {
  font-size: 12px;
  color: var(--text-secondary);
}

.dot-stats__value {
  font-size: 15px;
  font-weight: 600;
}
</style>
