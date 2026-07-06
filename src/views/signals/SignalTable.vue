<!--
 * SignalTable 信号列表表格组件
 * 使用 BaseTable 基础列表组件
-->
<template>
  <BaseTable
    :columns="columns"
    :data="signals"
    :loading="loading"
    :show-actions="showTrigger"
    :action-width="80"
  >
    <!-- 操作列：仅活跃信号可触发 -->
    <template #action="{ row }">
      <el-button v-if="row.status === 'ACTIVE'" size="small" text type="primary" @click="$emit('trigger', row)">触发</el-button>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
import type { SignalItem } from '@/types'
import { formatMoney, formatDateTime } from '@/utils/format'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'

/* 信号类型映射 */
const signalTypeMap: Record<string, string> = { BUY: '买入', SELL: '卖出', STOP_LOSS: '止损', TAKE_PROFIT: '止盈', WATCH: '观望' }
/* 信号状态映射 */
const signalStatusMap: Record<string, string> = { ACTIVE: '活跃', TRIGGERED: '已触发', EXPIRED: '已过期' }

defineProps<{
  signals: SignalItem[]
  loading?: boolean
  showTrigger?: boolean
}>()

defineEmits<{
  trigger: [row: SignalItem]
}>()

/* 列配置 */
const columns: ColumnConfig[] = [
  { prop: 'createdAt', label: '时间', width: 140, formatter: (row) => formatDateTime(row.createdAt) },
  { prop: 'sourceName', label: '来源', width: 100 },
  { prop: 'stockCode', label: '代码', width: 80 },
  { prop: 'stockName', label: '名称', width: 100 },
  { prop: 'signalType', label: '信号', width: 70, badge: (row) => ({
    text: signalTypeMap[row.signalType] || row.signalType,
    class: row.signalType === 'BUY' ? 'badge-buy' : 'badge-sell',
  }) },
  { prop: 'triggerPrice', label: '触发价', width: 100, align: 'right', formatter: (row) => row.triggerPrice ? formatMoney(row.triggerPrice) : '-' },
  { prop: 'status', label: '状态', width: 90, badge: (row) => ({
    text: signalStatusMap[row.status] || row.status,
    class: row.status === 'TRIGGERED' ? 'badge-done' : row.status === 'ACTIVE' ? 'badge-wait' : 'badge-cancel',
  }) },
]
</script>
