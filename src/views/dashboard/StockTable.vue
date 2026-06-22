<!--
 * StockTable 股票管理表格组件
 * 展示股票列表，支持编辑/删除操作
-->
<template>
  <el-table :data="stocks" v-loading="loading" stripe style="width: 100%; font-size: 13px;">
    <el-table-column prop="stockCode" label="代码" width="90" />
    <el-table-column prop="stockName" label="名称" width="120">
      <template #default="{ row }"><strong>{{ row.stockName }}</strong></template>
    </el-table-column>
    <el-table-column prop="note" label="备注" min-width="160">
      <template #default="{ row }">
        <span style="color: var(--text-secondary);">{{ row.note || '-' }}</span>
      </template>
    </el-table-column>
    <el-table-column prop="tag" label="页签" width="120">
      <template #default="{ row }">
        <span v-if="row.tag" class="badge badge-tag">{{ row.tag }}</span>
        <span v-else style="color: var(--text-secondary);">-</span>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="120" fixed="right">
      <template #default="{ row }">
        <el-button size="small" text type="primary" @click="$emit('edit', row)">编辑</el-button>
        <el-button size="small" text type="danger" @click="$emit('delete', row)">删除</el-button>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import type { StockItem } from '@/types'

defineProps<{
  stocks: StockItem[]
  loading?: boolean
}>()

defineEmits<{
  edit: [row: StockItem]
  delete: [row: StockItem]
}>()
</script>

<style scoped>
.badge-tag {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 4px;
  font-size: 12px;
  background: var(--info-light, #ecf5ff);
  color: var(--info, #409eff);
}
</style>
