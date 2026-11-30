<!--
 * ConditionOrderSummary 条件单汇总 KPI 条
 * 4 个模块：状态分布 / 数量汇总 / 触发价区间 / 临期提醒。
 * 状态 chip 与临期均可点击，驱动父组件筛选/高亮。
-->
<template>
  <div class="co-summary">
    <!-- 状态分布：点击 chip 筛选对应分组 -->
    <div class="co-summary__cell">
      <div class="co-summary__label">状态分布</div>
      <div class="co-summary__chips">
        <button
          v-for="bucket in buckets"
          :key="bucket"
          type="button"
          class="co-summary__chip"
          :class="[`co-summary__chip--${bucket}`, { 'is-active': activeBucket === bucket }]"
          @click="emit('toggle-bucket', bucket)"
        >
          {{ meta(bucket).label }} {{ summary.counts[bucket] }}
        </button>
      </div>
    </div>

    <!-- 数量汇总：计划/已成交/剩余 + 进度条 -->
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

    <!-- 触发价区间 -->
    <div class="co-summary__cell">
      <div class="co-summary__label">触发价区间</div>
      <div class="co-summary__range">
        <template v-if="summary.rangeMin != null && summary.rangeMax != null">
          {{ summary.rangeMin }} ~ {{ summary.rangeMax }}
        </template>
        <span v-else class="co-summary__muted">—</span>
      </div>
    </div>

    <!-- 临期提醒：点击仅高亮临期行 -->
    <button
      type="button"
      class="co-summary__cell co-summary__cell--expire"
      :class="{ 'is-active': highlightExpiring }"
      @click="emit('toggle-expiring')"
    >
      <div class="co-summary__label">临期提醒</div>
      <div class="co-summary__expire">
        <div v-if="summary.expiringSoon1 > 0" class="co-summary__expire-item co-summary__expire-item--danger">
          {{ summary.expiringSoon1 }} 条 1 日内到期
        </div>
        <div v-if="summary.expiringSoon2 > 0" class="co-summary__expire-item co-summary__expire-item--warning">
          {{ summary.expiringSoon2 }} 条 2 日内到期
        </div>
        <div v-if="summary.expiringSoon1 === 0 && summary.expiringSoon2 === 0" class="co-summary__muted">
          暂无临期
        </div>
      </div>
    </button>
  </div>
</template>

<script setup lang="ts">
import { CONDITION_BUCKET_META, CONDITION_BUCKET_ORDER, type ConditionBucket, type ConditionSummary } from '../composables/useConditionOrders'

defineOptions({ name: 'ConditionOrderSummary' })

defineProps<{
  summary: ConditionSummary
  activeBucket: ConditionBucket | null
  highlightExpiring: boolean
}>()

const emit = defineEmits<{
  'toggle-bucket': [bucket: ConditionBucket]
  'toggle-expiring': []
}>()

const buckets = CONDITION_BUCKET_ORDER
function meta(bucket: ConditionBucket) {
  return CONDITION_BUCKET_META[bucket]
}
</script>

<style scoped>
.co-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.co-summary__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.co-summary__chip {
  border: 1px solid var(--border-lighter, #ebeef5);
  background: #fff;
  border-radius: 3px;
  padding: 1px 6px;
  font-size: 11px;
  cursor: pointer;
  color: var(--text-secondary, #909399);
}
.co-summary__chip--pending { color: var(--el-color-warning, #e6a23c); }
.co-summary__chip--partial { color: var(--el-color-primary, #409eff); }
.co-summary__chip--filled { color: var(--el-color-success, #67c23a); }
.co-summary__chip--cancelled { color: var(--text-secondary, #909399); }
.co-summary__chip.is-active {
  font-weight: 600;
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-color: var(--el-color-primary, #409eff);
}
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

.co-summary__cell--expire {
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 2px;
  text-align: left;
  background: transparent;
}
.co-summary__cell--expire.is-active {
  border-color: var(--el-color-primary, #409eff);
  background: var(--el-color-primary-light-9, #ecf5ff);
}
.co-summary__expire { display: flex; flex-direction: column; gap: 2px; }
.co-summary__expire-item { font-size: 12px; font-weight: 600; }
.co-summary__expire-item--danger { color: var(--el-color-danger, #f56c6c); }
.co-summary__expire-item--warning { color: var(--el-color-warning, #e6a23c); }
</style>
