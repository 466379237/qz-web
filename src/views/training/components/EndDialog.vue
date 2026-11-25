<!--
 * 训练结束报告：结束原因 + 最终资产 / 收益率 / 累计收益 / 已实现盈亏 / 浮动盈亏 / 胜率 / 最大回撤 / 成交笔数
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
        <div class="end-k">
          收益率（含浮亏）
          <el-tooltip :content="TRAINING_PNL_HINTS.cum" placement="top">
            <span class="end-help">?</span>
          </el-tooltip>
        </div>
        <div class="end-v" :class="stats.retPct >= 0 ? 'up' : 'down'">
          {{ stats.retPct >= 0 ? '+' : '' }}{{ stats.retPct.toFixed(2) }}%
        </div>
      </div>
      <div class="end-item">
        <div class="end-k">
          累计收益（含浮亏）
          <el-tooltip :content="TRAINING_PNL_HINTS.cum" placement="top">
            <span class="end-help">?</span>
          </el-tooltip>
        </div>
        <div class="end-v" :class="stats.cum >= 0 ? 'up' : 'down'">{{ signed(stats.cum) }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">
          已实现盈亏（不含浮亏）
          <el-tooltip :content="TRAINING_PNL_HINTS.realizedPnl" placement="top">
            <span class="end-help">?</span>
          </el-tooltip>
        </div>
        <div class="end-v" :class="stats.realizedPnl >= 0 ? 'up' : 'down'">{{ signed(stats.realizedPnl) }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">
          浮动盈亏
          <el-tooltip :content="TRAINING_PNL_HINTS.floatPnl" placement="top">
            <span class="end-help">?</span>
          </el-tooltip>
        </div>
        <div class="end-v" :class="floatPnl >= 0 ? 'up' : 'down'">{{ signed(floatPnl) }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">
          已平仓胜率（不含未平仓）
          <el-tooltip :content="TRAINING_PNL_HINTS.winRate" placement="top">
            <span class="end-help">?</span>
          </el-tooltip>
        </div>
        <div class="end-v">{{ stats.winRate == null ? '--' : `${stats.winRate.toFixed(1)}%` }}</div>
      </div>
      <div class="end-item">
        <div class="end-k">最大回撤</div>
        <div class="end-v">-{{ stats.maxDrawdown.toFixed(2) }}%</div>
      </div>
      <div class="end-item">
        <div class="end-k">成交笔数</div>
        <div class="end-v">{{ stats.fills }} 笔</div>
      </div>
    </div>
    <p class="end-equation">
      已实现 {{ signed(stats.realizedPnl) }} + 浮动 {{ signed(floatPnl) }} = 累计 {{ signed(stats.cum) }}
    </p>
    <p class="end-note">
      收益率 =（最终总资产 − 初始资金）/ 初始资金，最终总资产 = 现金 + 持仓市值，已包含未平仓浮动盈亏；未平仓持仓不计入已平仓胜率。
    </p>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">留在盘面</el-button>
      <el-button type="primary" @click="emit('restart')">新训练</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TrainingSession, TrainingStats } from '@/types'
import { TRAINING_PNL_HINTS } from '@/constants/training'

defineOptions({ name: 'TrainingEndDialog' })

const props = defineProps<{
  modelValue: boolean
  session: TrainingSession
  stats: TrainingStats
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  restart: []
}>()

/** 浮动盈亏：累计收益 − 已实现盈亏（与资产条同源） */
const floatPnl = computed(() =>
  props.session.position > 0
    ? Number((props.stats.cum - props.stats.realizedPnl).toFixed(2))
    : 0,
)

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
.end-equation {
  margin: 10px 0 0;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
}
.end-help {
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
.up {
  color: var(--el-color-danger);
}
.down {
  color: var(--el-color-success);
}
</style>
