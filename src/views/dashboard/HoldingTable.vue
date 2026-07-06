<!--
 * HoldingTable 持仓明细表格组件
 * 展示当前持仓列表
-->
<template>
  <div>
    <!-- 操作栏 -->
    <div style="padding: 12px 0; display: flex; justify-content: flex-end;">
      <el-button type="primary" :loading="syncing" @click="handleSyncPrice">
        <el-icon><Refresh /></el-icon>
        同步股价
      </el-button>
    </div>

    <!-- 持仓列表：使用 BaseTable 基础列表组件 -->
    <BaseTable
      :columns="columns"
      :data="holdings"
      :loading="loading"
      stripe
      show-actions
      :action-width="100"
    >
      <!-- 名称列：加粗显示 -->
      <template #col-stockName="{ row }">
        <strong>{{ row.stockName }}</strong>
      </template>
      <!-- 盈亏列：金额 + 百分比，涨跌样式 -->
      <template #col-unrealizedPnl="{ row }">
        <span :class="row.unrealizedPnl >= 0 ? 'up' : 'down'">
          {{ formatMoney(row.unrealizedPnl) }}
          <br />
          <span style="font-size: 11px;">({{ formatPercent(row.pnlRatio) }})</span>
        </span>
      </template>
      <!-- 操作列：详情按钮 -->
      <template #action="{ row }">
        <el-button size="small" type="primary" link @click="emit('detail', row.stockCode)">
          详情
        </el-button>
      </template>
    </BaseTable>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import type { HoldingItem } from '@/types'
import type { ColumnConfig } from '@/components/base'
import { BaseTable } from '@/components/base'
import { formatMoney, formatPercent } from '@/utils/format'
import { syncStockPrices } from '@/api/holding'

defineProps<{
  holdings: HoldingItem[]
  loading?: boolean
}>()

const emit = defineEmits<{
  refresh: []
  detail: [stockCode: string]
}>()

const syncing = ref(false)

/* 表格列配置：代码、名称、数量、成本价、现价、市值、盈亏 */
const columns: ColumnConfig[] = [
  { prop: 'stockCode', label: '代码', width: 90 },
  { prop: 'stockName', label: '名称', width: 120 },
  { prop: 'holdingQuantity', label: '数量', width: 80, align: 'right' },
  { prop: 'avgCostPrice', label: '成本价', width: 100, align: 'right', formatter: (row) => formatMoney(row.avgCostPrice) },
  { prop: 'latestPrice', label: '现价', width: 100, align: 'right', formatter: (row) => formatMoney(row.latestPrice) },
  { prop: 'marketValue', label: '市值', width: 120, align: 'right', formatter: (row) => formatMoney(row.marketValue) },
  { prop: 'unrealizedPnl', label: '盈亏', width: 120, align: 'right' },
]

/** 同步股价 */
async function handleSyncPrice() {
  syncing.value = true
  try {
    const res = await syncStockPrices()
    ElMessage.success(res.data.message)
    // 同步成功后刷新持仓数据
    emit('refresh')
  } catch {
    ElMessage.error('同步股价失败')
  } finally {
    syncing.value = false
  }
}
</script>

<style scoped>
.up { color: var(--success); }
.down { color: var(--danger); }

/* 持仓表格内边距 */
.el-table {
  padding: 8px 10px;
}
</style>
