<!--
 * SignalTable 信号列表表格组件
-->
<template>
  <el-table :data="signals" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
    <el-table-column label="时间" width="140">
      <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
    </el-table-column>
    <el-table-column prop="sourceName" label="来源" width="100" />
    <el-table-column prop="stockCode" label="代码" width="80" />
    <el-table-column prop="stockName" label="名称" width="100" />
    <el-table-column label="信号" width="70">
      <template #default="{ row }">
        <span class="badge" :class="row.signalType === 'BUY' ? 'badge-buy' : 'badge-sell'">
          {{ signalTypeMap[row.signalType as keyof typeof signalTypeMap] || row.signalType }}
        </span>
      </template>
    </el-table-column>
    <el-table-column prop="triggerPrice" label="触发价" width="100" align="right">
      <template #default="{ row }">{{ row.triggerPrice ? formatMoney(row.triggerPrice) : '-' }}</template>
    </el-table-column>
    <el-table-column label="状态" width="90">
      <template #default="{ row }">
        <span class="badge" :class="{ 'badge-done': row.status === 'TRIGGERED', 'badge-wait': row.status === 'ACTIVE', 'badge-cancel': row.status === 'EXPIRED' }">
          {{ signalStatusMap[row.status as keyof typeof signalStatusMap] || row.status }}
        </span>
      </template>
    </el-table-column>
    <el-table-column v-if="showTrigger" label="操作" width="80" fixed="right">
      <template #default="{ row }">
        <el-button v-if="row.status === 'ACTIVE'" size="small" text type="primary" @click="$emit('trigger', row)">触发</el-button>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { SignalItem } from '@/types'
import { formatMoney, formatDateTime } from '@/utils/format'

const signalTypeMap: Record<string, string> = { BUY: '买入', SELL: '卖出', STOP_LOSS: '止损', TAKE_PROFIT: '止盈', WATCH: '观望' }
const signalStatusMap: Record<string, string> = { ACTIVE: '活跃', TRIGGERED: '已触发', EXPIRED: '已过期' }

defineProps<{
  signals: SignalItem[]
  loading?: boolean
  showTrigger?: boolean
}>()

defineEmits<{
  trigger: [row: SignalItem]
}>()
</script>
