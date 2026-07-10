<!--
 * 上传记录模块
 * 展示每次上传快照的批次列表，支持查询、查看详情和删除整批
-->
<template>
  <ListPage>
    <!-- 查询栏 -->
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <!-- 表格 -->
    <template #table>
      <BaseTable
        :columns="columns"
        :data="batches"
        :loading="loading"
        stripe
        show-selection="false"
        show-actions
        action-width="160"
      >
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleViewDetail(row)">查看详情</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>

    <!-- 详情弹窗 -->
    <template #dialog>
      <el-dialog v-model="detailVisible" title="批次详情" width="800px">
        <el-table :data="detailRecords" border stripe size="small" max-height="500">
          <el-table-column prop="stockCode" label="代码" width="90" />
          <el-table-column prop="stockName" label="名称" width="100" />
          <el-table-column prop="quantity" label="数量" width="80" align="right" />
          <el-table-column prop="costPrice" label="成本价" width="100" align="right">
            <template #default="{ row }">¥{{ Number(row.costPrice).toFixed(3) }}</template>
          </el-table-column>
          <el-table-column prop="latestPrice" label="最新价" width="100" align="right">
            <template #default="{ row }">¥{{ Number(row.latestPrice).toFixed(3) }}</template>
          </el-table-column>
          <el-table-column prop="marketValue" label="市值" width="110" align="right">
            <template #default="{ row }">¥{{ Number(row.marketValue).toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="unrealizedPnl" label="盈亏" width="130" align="right">
            <template #default="{ row }">
              <span :class="Number(row.unrealizedPnl) >= 0 ? 'up' : 'down'">
                ¥{{ Number(row.unrealizedPnl).toFixed(2) }}
                ({{ Number(row.pnlRatio).toFixed(2) }}%)
              </span>
            </template>
          </el-table-column>
        </el-table>
      </el-dialog>
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSnapshotBatches, deleteSnapshotBatch, getSnapshotBatchDetail } from '@/api/holding'
import type { SnapshotBatch } from '@/types'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'

const loading = ref(false)
const batches = ref<SnapshotBatch[]>([])

/** 详情弹窗 */
const detailVisible = ref(false)
const detailRecords = ref<any[]>([])

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'dateRange', label: '上传时间', type: 'dateRange', width: '240px' },
]

/** 查询条件 */
const filters = reactive({
  dateRange: null as [string, string] | null,
})

/** 表格列配置 */
const columns: ColumnConfig[] = [
  { prop: 'snapshotDate', label: '上传时间', width: 140 },
  { prop: 'stockCount', label: '股票数量', width: 100, align: 'right', formatter: (row) => `${row.stockCount} 只` },
]

/** 加载批次列表 */
async function loadBatches(startDate?: string, endDate?: string) {
  loading.value = true
  try {
    const params: Record<string, string> = {}
    if (startDate) params.startDate = startDate
    if (endDate) params.endDate = endDate
    const res = await getSnapshotBatches(params)
    batches.value = res.data || []
  } catch {
    ElMessage.error('加载上传记录失败')
  } finally {
    loading.value = false
  }
}

/** 查询 */
function handleSearch() {
  let startDate: string | undefined
  let endDate: string | undefined
  if (filters.dateRange) {
    startDate = filters.dateRange[0]
    endDate = filters.dateRange[1]
  }
  loadBatches(startDate, endDate)
}

/** 重置 */
function handleReset() {
  filters.dateRange = null
  loadBatches()
}

/** 查看批次详情 */
async function handleViewDetail(batch: SnapshotBatch) {
  try {
    const res = await getSnapshotBatchDetail(batch.batchId)
    detailRecords.value = res.data.records
    detailVisible.value = true
  } catch {
    ElMessage.error('加载详情失败')
  }
}

/** 删除批次 */
async function handleDelete(batch: SnapshotBatch) {
  try {
    await ElMessageBox.confirm(
      `确定删除 ${batch.snapshotDate} 的上传记录吗？该批次包含 ${batch.stockCount} 只股票数据。`,
      '确认删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
    const res = await deleteSnapshotBatch(batch.batchId)
    if (res.code === 0 && res.data) {
      ElMessage.success(`已删除 ${res.data.deletedCount} 条记录`)
    } else {
      ElMessage.error(res.message || '删除失败')
      return
    }
    await loadBatches()
  } catch (err: any) {
    // 用户取消确认框时不提示，API 异常时显示错误
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

onMounted(() => {
  loadBatches()
})
</script>

<style scoped>
.up { color: var(--el-color-danger); }
.down { color: var(--el-color-success); }
</style>
