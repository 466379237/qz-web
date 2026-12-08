<!-- 批量测试逐策略进度 -->
<template>
  <div class="test-progress">
    <div class="test-progress__head">
      逐个执行中 · 已用时 {{ elapsed }} 秒 · 完成 {{ doneCount }}/{{ items.length }}
    </div>
    <div v-for="item in items" :key="item.strategyId" class="test-progress__item">
      <span class="test-progress__dot" :class="`test-progress__dot--${item.status}`"></span>
      <span class="test-progress__name">{{ item.strategyName }}</span>
      <span class="test-progress__meta">
        <template v-if="item.status === 'done' && item.result">
          盈利 {{ formatMoney(item.result.metrics.profit) }} ·
          回撤 {{ formatMoney(-item.result.metrics.maxDrawdownAmount) }} ·
          持仓 {{ item.result.metrics.finalPosition }} 股
        </template>
        <template v-else-if="item.status === 'error'">{{ item.message || '执行失败' }}</template>
        <template v-else-if="item.status === 'running'">正在计算信号与成交…</template>
        <template v-else>等待执行</template>
      </span>
      <span class="test-progress__pill" :class="`test-progress__pill--${item.status}`">
        {{ statusText(item.status) }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TestProgressItem } from '@/composables/useStrategyTestCompare'
import { formatMoney } from '@/utils/format'

const props = defineProps<{
  items: TestProgressItem[]
  elapsed: number
}>()

const doneCount = computed(() => props.items.filter((item) => item.status === 'done' || item.status === 'error').length)

function statusText(status: TestProgressItem['status']): string {
  if (status === 'done') return '完成'
  if (status === 'running') return '运行中'
  if (status === 'error') return '失败'
  return '等待'
}
</script>

<style scoped>
.test-progress {
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  overflow: hidden;
  margin: 12px 0 4px;
}
.test-progress__head {
  padding: 8px 14px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  background: var(--el-fill-color-lighter);
}
.test-progress__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.test-progress__dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: 0 0 auto;
  background: var(--el-text-color-placeholder);
}
.test-progress__dot--running { background: var(--el-color-primary); box-shadow: 0 0 0 4px var(--el-color-primary-light-9); }
.test-progress__dot--done { background: var(--el-color-success); }
.test-progress__dot--error { background: var(--el-color-danger); }
.test-progress__name { font-weight: 600; min-width: 110px; }
.test-progress__meta { color: var(--el-text-color-secondary); font-size: 12px; }
.test-progress__pill {
  margin-left: auto;
  padding: 1px 9px;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
}
.test-progress__pill--running { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.test-progress__pill--done { color: var(--el-color-success); background: var(--el-color-success-light-9); }
.test-progress__pill--error { color: var(--el-color-danger); background: var(--el-color-danger-light-9); }
</style>
