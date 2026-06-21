<!--
 * HoldingTable 持仓明细表格组件
 * 展示当前持仓列表
-->
<template>
  <el-table :data="holdings" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
    <el-table-column prop="stockCode" label="代码" width="90" />
    <el-table-column prop="stockName" label="名称" width="120">
      <template #default="{ row }"><strong>{{ row.stockName }}</strong></template>
    </el-table-column>
    <el-table-column prop="holdingQuantity" label="数量" width="80" align="right" />
    <el-table-column prop="avgCostPrice" label="成本价" width="100" align="right">
      <template #default="{ row }">{{ formatMoney(row.avgCostPrice) }}</template>
    </el-table-column>
    <el-table-column prop="latestPrice" label="现价" width="100" align="right">
      <template #default="{ row }">{{ formatMoney(row.latestPrice) }}</template>
    </el-table-column>
    <el-table-column prop="marketValue" label="市值" width="120" align="right">
      <template #default="{ row }">{{ formatMoney(row.marketValue) }}</template>
    </el-table-column>
    <el-table-column prop="unrealizedPnl" label="盈亏" width="120" align="right">
      <template #default="{ row }">
        <span :class="row.unrealizedPnl >= 0 ? 'up' : 'down'">
          {{ formatMoney(row.unrealizedPnl) }}
          <br/>
          <span style="font-size: 11px;">({{ formatPercent(row.pnlRatio) }})</span>
        </span>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { HoldingItem } from '@/types'
import { formatMoney, formatPercent } from '@/utils/format'

defineProps<{
  holdings: HoldingItem[]
  loading?: boolean
}>()
</script>

<style scoped>
.up { color: var(--success); }
.down { color: var(--danger); }
</style>
