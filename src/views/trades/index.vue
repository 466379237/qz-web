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
        :data="pagedBatches"
        :loading="loading"
        stripe
        :show-selection="false"
        show-actions
        :action-width="160"
        :total="batches.length"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event"
        @size-change="handleSizeChange"
      >
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleViewDetail(row)">查看详情</el-button>
          <el-button
            v-if="!row.reviewId"
            size="small"
            type="success"
            link
            :loading="reviewingBatchId === row.batchId"
            @click="handleStartReview(row)"
          >复盘</el-button>
          <el-button
            v-else
            size="small"
            type="warning"
            link
            @click="handleViewReview(row)"
          >复盘详情</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>

    <!-- 详情弹窗 -->
    <template #dialog>
      <el-dialog v-model="detailVisible" title="批次详情" width="800px" draggable resizable>
        <el-table :data="detailRecords" border stripe size="small" max-height="500">
          <el-table-column prop="stockCode" label="代码" width="90" />
          <el-table-column prop="stockName" label="名称" width="100" />
          <el-table-column prop="quantity" label="数量" width="80" align="right" />
          <el-table-column prop="costPrice" label="成本价(含持有)" width="120" align="right">
            <template #default="{ row }">¥{{ formatPrice(row.costPrice, row.stockCode) }}</template>
          </el-table-column>
          <el-table-column prop="latestPrice" label="最新价" width="100" align="right">
            <template #default="{ row }">¥{{ formatPrice(row.latestPrice, row.stockCode) }}</template>
          </el-table-column>
          <el-table-column prop="marketValue" label="市值" width="110" align="right">
            <template #default="{ row }">¥{{ Number(row.marketValue).toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="dailyHoldingCost" label="当天持有成本" width="120" align="right">
            <template #default="{ row }">¥{{ Number(row.dailyHoldingCost || 0).toFixed(2) }}</template>
          </el-table-column>
          <el-table-column prop="roundHoldingCost" label="本轮累计持有" width="120" align="right">
            <template #default="{ row }">¥{{ Number(row.roundHoldingCost || 0).toFixed(2) }}</template>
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
defineOptions({ name: 'Trades' })

import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getSnapshotBatches, deleteSnapshotBatch, getSnapshotBatchDetail } from '@/api/holding'
import { createReview } from '@/api/review'
import { getMissingQuotes, confirmNewListings } from '@/composables/useNewListingConfirm'
import type { SnapshotBatch } from '@/types'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import { formatPrice } from '@/utils/format'

const router = useRouter()
const loading = ref(false)
const batches = ref<SnapshotBatch[]>([])
/** 当前正在创建复盘的 batchId（用于按钮 loading 状态） */
const reviewingBatchId = ref('')

/** 前端分页（批次量级小，全量拉取后本地分页即可） */
const page = ref(1)
const pageSize = ref(10)

const pagedBatches = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return batches.value.slice(start, start + pageSize.value)
})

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
  { prop: 'title', label: '标题', width: 160, formatter: (row) => row.title || '-' },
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
  page.value = 1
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
  page.value = 1
  loadBatches()
}

/** 每页条数变化 */
function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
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

/** 从上传记录跳转到复盘（无复盘记录时，直接创建并跳转到个人复盘页面） */
async function handleStartReview(batch: SnapshotBatch) {
  reviewingBatchId.value = batch.batchId
  try {
    // 直接调用 API 创建复盘，数据从 holding_snapshots 读取
    const reviewTitle = batch.title || `${batch.snapshotDate} 持仓复盘`
    let res = await createReview({
      title: reviewTitle,
      batchId: batch.batchId,
    })
    // 批次含无行情证券（新股/新债）→ 确认后带 newListingCodes 重试
    const missing = getMissingQuotes(res)
    if (missing) {
      const codes = await confirmNewListings(missing)
      if (!codes) return
      res = await createReview({
        title: reviewTitle,
        batchId: batch.batchId,
        newListingCodes: codes,
      })
    }
    if (res.code !== 0 || !res.data?.uuid) {
      ElMessage.error(res.message || '创建复盘失败')
      return
    }
    // 跳转到个人复盘页面（使用uuid）
    ElMessage.success('复盘创建成功，请开始个人复盘')
    router.push({ path: '/reviews/personal', query: { uuid: res.data.uuid } })
  } catch (err: any) {
    ElMessage.error(err.response?.data?.message || err.message || '创建复盘失败')
    console.error('创建复盘失败', err)
  } finally {
    reviewingBatchId.value = ''
  }
}

/** 查看复盘详情（已有复盘记录时） */
function handleViewReview(batch: SnapshotBatch) {
  router.push({ path: '/reviews/personal', query: { id: batch.reviewId } })
}

onMounted(() => {
  loadBatches()
})
</script>

<style scoped>
.up { color: var(--rise); }
.down { color: var(--fall); }
</style>
