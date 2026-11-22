<!--
 * 训练结束报告：结束原因 + 最终资产 / 收益率 / 胜率 / 最大回撤 / 成交笔数
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="训练结束"
    width="460px"
    :close-on-click-modal="false"
    @update:model-value="handleVisible"
  >
    <div class="end-reason">{{ session.endReason || '训练已结束' }}</div>
    <div class="end-grid">
      <div class="end-item">
        <div class="end-k">最终总资产</div>
        <div class="end-v">{{ money(stats.equity) }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">收益率</div>
        <div class="end-v" :class="stats.retPct >= 0 ? 'up' : 'down'">
          {{ stats.retPct >= 0 ? '+' : '' }}{{ stats.retPct.toFixed(2) }}%
        </div>
      </div>
      <div class="end-item">
        <div class="end-k">已平仓胜率</div>
        <div class="end-v">{{ stats.winRate == null ? '--' : `${stats.winRate.toFixed(1)}%` }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">最大回撤</div>
        <div class="end-v">-{{ stats.maxDrawdown.toFixed(2) }}%</div>
      </div>
      <div class="end-item">
        <div class="end-k">已实现盈亏</div>
        <div class="end-v" :class="stats.realizedPnl >= 0 ? 'up' : 'down'">{{ signed(stats.realizedPnl) }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">成交笔数</div>
        <div class="end-v">{{ stats.fills }} 笔</div>
      </div>
    </div>
    <p class="end-note">未平仓持仓只计入最终总资产与浮动盈亏，不计入已平仓胜率。</p>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">留在盘面</el-button>
      <el-button type="primary" @click="emit('restart')">新训练</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import type { TrainingSession, TrainingStats } from '@/types'

defineOptions({ name: 'TrainingEndDialog' })

defineProps<{
  modelValue: boolean
  session: TrainingSession
  stats: TrainingStats
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  restart: []
}>()

function handleVisible(value: boolean): void {
  emit('update:modelValue', value)
}

function money(value: number): string {
  return `¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function signed(value: number): string {
  const prefix = value > 0 ? '+' : ''
  return `${prefix}¥${(value ?? 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
</script>

<style scoped>
.end-reason {
  font-size: 13px;
  color: var(--el-color-warning);
  margin-bottom: 12px;
}
.end-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.end-item {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
}
.end-k {
  font-size: 11px;
  color: var(--text-secondary);
}
.end-v {
  margin-top: 2px;
  font-size: 15px;
  font-weight: 600;
}
.end-note {
  margin: 12px 0 0;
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
</style>
