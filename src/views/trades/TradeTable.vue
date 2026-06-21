<!--
 * TradeTable 交易流水表格组件
-->
<template>
  <el-table :data="trades" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
    <el-table-column label="时间" width="140">
      <template #default="{ row }">{{ formatDateTime(row.tradeDate) }}</template>
    </el-table-column>
    <el-table-column prop="stockCode" label="代码" width="80" />
    <el-table-column prop="stockName" label="名称" width="100" />
    <el-table-column label="方向" width="70">
      <template #default="{ row }">
        <span class="badge" :class="row.direction === 'BUY' ? 'badge-buy' : 'badge-sell'">
          {{ row.direction === 'BUY' ? '买入' : '卖出' }}
        </span>
      </template>
    </el-table-column>
    <el-table-column prop="quantity" label="数量" width="80" align="right" />
    <el-table-column prop="price" label="价格" width="100" align="right">
      <template #default="{ row }">{{ formatMoney(row.price) }}</template>
    </el-table-column>
    <el-table-column prop="amount" label="金额" width="120" align="right">
      <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
    </el-table-column>
    <el-table-column prop="note" label="备注" min-width="120" />
    <el-table-column v-if="showActions" label="操作" width="120" fixed="right">
      <template #default="{ row }">
        <el-button size="small" text type="primary" @click="$emit('edit', row)">编辑</el-button>
        <el-button size="small" text type="danger" @click="$emit('delete', row)">删除</el-button>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { TradeItem } from '@/types'
import { formatMoney, formatDateTime } from '@/utils/format'

defineProps<{
  trades: TradeItem[]
  loading?: boolean
  showActions?: boolean
}>()

defineEmits<{
  edit: [row: TradeItem]
  delete: [row: TradeItem]
}>()
</script>
