<!--
 * TradeTable 交易流水表格组件
 * 使用 BaseTable 基础列表组件
-->
<template>
  <BaseTable
    :columns="columns"
    :data="trades"
    :loading="loading"
    :show-actions="showActions"
    :action-width="120"
    :total="total"
    :page="page"
    :page-size="pageSize"
    @page-change="(p: number) => $emit('page-change', p)"
    @size-change="(s: number) => $emit('size-change', s)"
  >
    <!-- 股票名称：名称 + 代码小字 -->
    <template #col-stockName="{ row }">
      <span class="stock-cell">
        <span class="stock-name">{{ row.stockName }}</span>
        <span class="stock-code">{{ row.stockCode }}</span>
      </span>
    </template>
    <!-- 操作列 -->
    <template #action="{ row }">
      <el-button size="small" text type="primary" @click="$emit('edit', row)">编辑</el-button>
      <el-button size="small" text type="danger" @click="$emit('delete', row)">删除</el-button>
    </template>
  </BaseTable>
</template>

<script setup lang="ts">
import type { TradeItem } from '@/types'
import { formatMoney, formatDateTime, formatPrice } from '@/utils/format'
import { BaseTable } from '@/components/base'
import type { ColumnConfig } from '@/components/base'

defineProps<{
  trades: TradeItem[]
  loading?: boolean
  showActions?: boolean
  total?: number
  page?: number
  pageSize?: number
}>()

defineEmits<{
  edit: [row: TradeItem]
  delete: [row: TradeItem]
  'page-change': [page: number]
  'size-change': [size: number]
}>()

/* 列配置 */
const columns: ColumnConfig[] = [
  { prop: 'tradeDate', label: '时间', width: 140, formatter: (row) => formatDateTime(row.tradeDate) },
  { prop: 'stockName', label: '名称', width: 110 },
  { prop: 'direction', label: '方向', width: 70, dictKey: 'trade_direction', badge: (row) => ({
    text: row.direction,
    class: row.direction === 'BUY' ? 'badge-buy' : 'badge-sell',
  }) },
  { prop: 'quantity', label: '数量', width: 80, align: 'right' },
  { prop: 'price', label: '价格', width: 100, align: 'right', formatter: (row) => (row.price != null ? `¥${formatPrice(row.price, row.stockCode)}` : '-') },
  { prop: 'amount', label: '金额', width: 120, align: 'right', formatter: (row) => formatMoney(row.amount) },
  { prop: 'note', label: '备注', minWidth: 120 },
]
</script>
