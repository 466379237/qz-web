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
      <el-table-column label="操作" width="100" align="center">
        <template #default="{ row }">
          <el-button size="small" type="primary" link @click="emit('detail', row.stockCode)">
            详情
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import type { HoldingItem } from '@/types'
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
