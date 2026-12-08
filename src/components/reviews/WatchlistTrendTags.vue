<script setup lang="ts">
/**
 * 关注股趋势参数标签
 * 展示本轮趋势筛选依据：当日换手率 vs 近 20 日均值、命中的近期热门板块。
 * 仅做展示，不参与筛选判定（判定在 qz-backend watchlistTrendPolicy）。
 */
import type { WatchlistPurchaseCheckItem } from '@/types'

defineOptions({ name: 'WatchlistTrendTags' })

defineProps<{
  item: WatchlistPurchaseCheckItem
}>()

function formatPct(val?: number | null) {
  if (val == null || !Number.isFinite(Number(val))) return '-'
  return `${Number(val).toFixed(2)}%`
}
</script>

<template>
  <div v-if="item.turnoverRate != null || (item.hotSectors && item.hotSectors.length)" class="wtt">
    <span v-if="item.turnoverRate != null" class="wtt__turnover">
      换手 {{ formatPct(item.turnoverRate) }}
      <template v-if="item.turnoverMa20 != null">（20日均 {{ formatPct(item.turnoverMa20) }}）</template>
    </span>
    <span v-if="item.hotSectors && item.hotSectors.length" class="wtt__hot">
      热门板块：{{ item.hotSectors.join('、') }}
    </span>
  </div>
</template>

<style scoped>
.wtt {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: -4px 0 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.wtt__turnover {
  color: var(--el-color-warning);
}
.wtt__hot {
  color: var(--el-color-danger);
}
</style>
