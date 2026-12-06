<!-- 条件单汇总只展示关键结果，筛选统一由列表工具栏负责，避免状态信息重复。 -->
<template>
  <div class="co-summary">
    <div class="co-summary__cell">
      <div class="co-summary__label">状态分布</div>
      <div class="co-summary__counts">
        <span v-for="bucket in buckets" :key="bucket" :class="`co-summary__count--${bucket}`">
          {{ meta(bucket).label }} <b>{{ summary.counts[bucket] }}</b>
        </span>
      </div>
    </div>

    <div class="co-summary__cell">
      <div class="co-summary__label">数量汇总</div>
      <div class="co-summary__qty">
        计划 <b>{{ summary.totalPlan }}</b>
        <span class="co-summary__dot">·</span>
        已成交 <b>{{ summary.totalExecuted }}</b>
        <span class="co-summary__dot">·</span>
        剩余 <b>{{ summary.remaining }}</b>
      </div>
      <div class="co-summary__bar">
        <div class="co-summary__bar-inner" :style="{ width: `${Math.round(summary.progress * 100)}%` }" />
      </div>
    </div>

    <div class="co-summary__cell">
      <div class="co-summary__label">触发价区间</div>
      <div class="co-summary__range">
        <template v-if="summary.rangeMin != null && summary.rangeMax != null">
          {{ summary.rangeMin }} ~ {{ summary.rangeMax }}
        </template>
        <span v-else class="co-summary__muted">—</span>
      </div>
    </div>

    <div class="co-summary__cell">
      <div class="co-summary__label">临期提醒</div>
      <div class="co-summary__expire">
        <span v-if="summary.expiringSoon1" class="co-summary__expire-item--danger">{{ summary.expiringSoon1 }} 条 1 日内到期</span>
        <span v-if="summary.expiringSoon2" class="co-summary__expire-item--warning">{{ summary.expiringSoon2 }} 条 2 日内到期</span>
        <span v-if="!summary.expiringSoon1 && !summary.expiringSoon2" class="co-summary__muted">暂无临期</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CONDITION_BUCKET_META, CONDITION_BUCKET_ORDER, type ConditionSummary } from '../composables/useConditionOrders'

defineOptions({ name: 'ConditionOrderSummary' })

defineProps<{
  summary: ConditionSummary
}>()

const buckets = CONDITION_BUCKET_ORDER
function meta(bucket: typeof buckets[number]) {
  return CONDITION_BUCKET_META[bucket]
}
</script>

<style scoped>
.co-summary {
  display: grid;
  grid-template-columns: 1.2fr 1.4fr 1fr 1fr;
  gap: 8px;
  padding: 10px;
  margin-bottom: 8px;
  background: var(--fill-color-lighter, #fafafa);
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
}
.co-summary__cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.co-summary__label {
  font-size: 11px;
  color: var(--text-secondary, #909399);
}
.co-summary__counts {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 8px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.co-summary__counts b {
  color: var(--text-primary, #303133);
}
.co-summary__count--pending { color: var(--el-color-warning, #e6a23c); }
.co-summary__count--partial { color: var(--el-color-primary, #409eff); }
.co-summary__count--filled { color: var(--el-color-success, #67c23a); }
.co-summary__qty { font-size: 12px; color: var(--text-primary, #303133); }
.co-summary__dot { color: var(--text-placeholder, #c0c4cc); margin: 0 2px; }
.co-summary__bar {
  height: 4px;
  border-radius: 2px;
  background: var(--fill-color, #e4e7ed);
  overflow: hidden;
}
.co-summary__bar-inner {
  height: 100%;
  background: var(--el-color-primary, #409eff);
}
.co-summary__range { font-size: 12px; color: var(--text-primary, #303133); font-weight: 600; }
.co-summary__muted { color: var(--text-placeholder, #c0c4cc); font-size: 12px; }
.co-summary__expire { display: flex; flex-direction: column; gap: 2px; font-size: 12px; }
.co-summary__expire-item--danger { color: var(--el-color-danger, #f56c6c); }
.co-summary__expire-item--warning { color: var(--el-color-warning, #e6a23c); }

@media (max-width: 760px) {
  .co-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
