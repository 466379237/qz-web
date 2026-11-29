<!--
 * 盘中触价提示（示意）
 * 来源：后端基于当日 5 分钟档预计算的触价点；本弹窗只做提示与暂停，
 * 不产生任何成交——最终成交仍以当日收盘后的日线撮合为准，文案必须写明。
-->
<template>
  <el-dialog
    :model-value="triggers.length > 0"
    width="460px"
    :close-on-click-modal="false"
    append-to-body
    class="trigger-dialog"
    title="条件单触价提示"
    @update:model-value="handleVisible"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="盘中触价提示（示意），成交以收盘撮合为准"
      description="播放已暂停；关闭本提示后从下一档继续播放。"
    />

    <el-table :data="triggers" size="small" class="trigger-dialog__table">
      <el-table-column label="条件单" min-width="110">
        <template #default="{ row }">
          <span>{{ modeLabel(row.mode) }}</span>
          <el-tag size="small" :type="row.side === 'buy' ? 'danger' : 'success'" effect="plain">
            {{ row.side === 'buy' ? '买' : '卖' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="触价时刻" width="90" align="center">
        <template #default="{ row }">{{ row.time }}</template>
      </el-table-column>
      <el-table-column label="触发价" width="110" align="right">
        <template #default="{ row }">{{ formatPrice(row.triggerPrice) }}</template>
      </el-table-column>
      <el-table-column label="当档价" width="110" align="right">
        <template #default="{ row }">{{ formatPrice(row.barPrice) }}</template>
      </el-table-column>
    </el-table>

    <template #footer>
      <el-button type="primary" @click="emit('close')">知道了，继续播放</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { priceDigitsOf } from '@/utils/trainingGrid'
import type { TrainingMinuteTrigger } from '@/types'

defineOptions({ name: 'TrainingConditionTriggerDialog' })

const props = defineProps<{
  triggers: TrainingMinuteTrigger[]
  stockCode?: string
}>()

const emit = defineEmits<{ close: [] }>()

const MODE_LABELS: Record<string, string> = {
  grid: '网格交易',
  tp_sl: '止盈止损',
  pullback_sell: '回落卖出',
  dip_buy: '反弹买入',
  rise_sell: '冲高卖出',
}

function modeLabel(mode: string): string {
  return MODE_LABELS[mode] || mode
}

function formatPrice(value: number): string {
  const digits = priceDigitsOf(props.stockCode || '000000')
  return Number(value || 0).toFixed(digits)
}

function handleVisible(visible: boolean): void {
  if (!visible) emit('close')
}
</script>

<style scoped>
.trigger-dialog__table {
  margin-top: 10px;
}
</style>
