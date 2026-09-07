<!--
 * 操作记录列表
 * 券商成交明细 Excel 导入存档，按成交日期筛选复盘查看
-->
<template>
  <ListPage>
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
        <template #extra>
          <el-button type="primary" @click="importVisible = true">导入 Excel</el-button>
        </template>
        <template v-if="selectedRows.length > 0" #bottom>
          <div style="display: flex; gap: 8px; align-items: center; padding-top: 8px;">
            <el-button size="small" type="danger" :loading="deleting" @click="handleBatchDelete">
              删除
            </el-button>
            <span style="font-size: 12px; color: var(--text-secondary);">已选 {{ selectedRows.length }} 项</span>
          </div>
        </template>
      </SearchBar>
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="records"
        :loading="loading"
        :total="total"
        :page="page"
        :page-size="pageSize"
        stripe
        show-selection
        show-actions
        action-width="140"
        @selection-change="handleSelectionChange"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <!-- 股票名称：名称 + 代码小字 -->
        <template #col-stockName="{ row }">
          <span class="stock-cell">
            <span class="stock-name">{{ row.stockName }}</span>
            <span class="stock-code">{{ row.stockCode }}</span>
          </span>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleViewDetail(row)">详情</el-button>
          <el-button size="small" type="danger" link @click="handleDeleteRow(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>

    <template #dialog>
      <!-- 导入弹窗 -->
      <el-dialog v-model="importVisible" title="导入操作记录" width="480px" destroy-on-close @closed="resetImport">
        <p class="import-hint">
          请上传券商成交明细 Excel（.xlsx / .xls），表头需包含：成交日期、成交时间、证券代码、证券名称、委托方向、成交数量、成交均价、成交金额等。
          文件可含多日数据，导入后按成交日期筛选查看。
        </p>
        <el-upload
          ref="uploadRef"
          drag
          :auto-upload="false"
          :limit="1"
          accept=".xlsx,.xls"
          :on-change="handleFileChange"
          :on-exceed="handleExceed"
          :on-remove="() => { importFile = null }"
        >
          <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
          <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
        </el-upload>
        <template #footer>
          <el-button @click="importVisible = false">取消</el-button>
          <el-button type="primary" :loading="importing" :disabled="!importFile" @click="handleImport">
            开始导入
          </el-button>
        </template>
      </el-dialog>

      <!-- 详情弹窗 -->
      <el-dialog v-model="detailVisible" title="操作记录详情" width="520px" destroy-on-close>
        <el-descriptions v-if="detailRow" :column="2" border size="small">
          <el-descriptions-item label="成交日期">{{ detailRow.tradeDate }}</el-descriptions-item>
          <el-descriptions-item label="成交时间">{{ detailRow.tradeTime }}</el-descriptions-item>
          <el-descriptions-item label="股票代码">{{ detailRow.stockCode }}</el-descriptions-item>
          <el-descriptions-item label="股票名称">{{ detailRow.stockName }}</el-descriptions-item>
          <el-descriptions-item label="委托方向">{{ detailRow.direction }}</el-descriptions-item>
          <el-descriptions-item label="成交数量">{{ detailRow.quantity }}</el-descriptions-item>
          <el-descriptions-item label="成交均价">{{ formatPrice(detailRow.avgPrice) }}</el-descriptions-item>
          <el-descriptions-item label="成交金额">{{ formatMoney(detailRow.amount) }}</el-descriptions-item>
          <el-descriptions-item label="佣金">{{ formatMoney(detailRow.commission) }}</el-descriptions-item>
          <el-descriptions-item label="其他费用">{{ formatMoney(detailRow.otherFee) }}</el-descriptions-item>
          <el-descriptions-item label="印花税">{{ formatMoney(detailRow.stampTax) }}</el-descriptions-item>
          <el-descriptions-item label="过户费">{{ formatMoney(detailRow.transferFee) }}</el-descriptions-item>
          <el-descriptions-item label="资金余额">{{ formatMoney(detailRow.cashBalance) }}</el-descriptions-item>
          <el-descriptions-item label="股份余额">{{ detailRow.shareBalance ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="导入批次" :span="2">{{ detailRow.importBatchId }}</el-descriptions-item>
        </el-descriptions>
      </el-dialog>
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'RecordOperations' })

import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox, type UploadFile, type UploadInstance } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getOperationRecords,
  importOperationRecords,
  deleteOperationRecords,
  deleteOperationRecord,
} from '@/api/operationRecord'
import type { OperationRecord } from '@/types'

/** 当天 YYYY-MM-DD */
function todayStr() {
  return dayjs().format('YYYY-MM-DD')
}

const loading = ref(false)
const deleting = ref(false)
const records = ref<OperationRecord[]>([])
const selectedRows = ref<OperationRecord[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const filters = reactive({
  tradeDate: todayStr() as string | null,
  dateRange: null as [string, string] | null,
  stockCode: '',
  direction: '' as string,
})

const searchFields: FieldConfig[] = [
  { prop: 'tradeDate', label: '成交日期', type: 'date', width: '160px' },
  { prop: 'dateRange', label: '日期范围', type: 'dateRange', width: '240px' },
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '代码', width: '120px' },
  {
    prop: 'direction',
    label: '委托方向',
    type: 'select',
    clearable: true,
    width: '140px',
    options: [
      { label: '证券买入', value: '证券买入' },
      { label: '证券卖出', value: '证券卖出' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'tradeDate', label: '成交日期', width: 110 },
  { prop: 'tradeTime', label: '成交时间', width: 100 },
  { prop: 'stockName', label: '名称', width: 120 },
  {
    prop: 'direction',
    label: '方向',
    width: 100,
    badge: (row) => ({
      text: row.direction,
      class: row.direction === '证券买入' ? 'badge-buy' : 'badge-sell',
    }),
  },
  { prop: 'quantity', label: '数量', width: 80, align: 'right' },
  {
    prop: 'avgPrice',
    label: '均价',
    width: 100,
    align: 'right',
    formatter: (row) => formatPrice(row.avgPrice),
  },
  {
    prop: 'amount',
    label: '金额',
    width: 110,
    align: 'right',
    formatter: (row) => formatMoney(row.amount),
  },
]

function formatPrice(v: string | number | null | undefined) {
  if (v == null || v === '') return '—'
  return Number(v).toFixed(3)
}

function formatMoney(v: string | number | null | undefined) {
  if (v == null || v === '') return '—'
  return Number(v).toFixed(2)
}

/** 组装查询参数 */
function buildQueryParams() {
  const params: Record<string, string | number> = {
    page: page.value,
    pageSize: pageSize.value,
  }
  if (filters.dateRange?.[0] && filters.dateRange?.[1]) {
    params.startDate = filters.dateRange[0]
    params.endDate = filters.dateRange[1]
  } else if (filters.tradeDate) {
    params.tradeDate = filters.tradeDate
  } else {
    params.tradeDate = todayStr()
  }
  if (filters.stockCode?.trim()) {
    params.stockCode = filters.stockCode.trim()
  }
  if (filters.direction) {
    params.direction = filters.direction
  }
  return params
}

async function loadList() {
  loading.value = true
  try {
    const res = await getOperationRecords(buildQueryParams())
    records.value = res.data?.list || []
    total.value = res.data?.total || 0
    page.value = res.data?.page || page.value
    pageSize.value = res.data?.pageSize || pageSize.value
    selectedRows.value = []
  } catch {
    ElMessage.error('加载操作记录失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  loadList()
}

function handleReset() {
  filters.tradeDate = todayStr()
  filters.dateRange = null
  filters.stockCode = ''
  filters.direction = ''
  page.value = 1
  loadList()
}

function handlePageChange(p: number) {
  page.value = p
  loadList()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadList()
}

function handleSelectionChange(rows: OperationRecord[]) {
  selectedRows.value = rows
}

/** 批量硬删除 */
async function handleBatchDelete() {
  if (selectedRows.value.length === 0) return
  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${selectedRows.value.length} 条操作记录吗？删除后不可恢复。`,
      '批量删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
    deleting.value = true
    const ids = selectedRows.value.map((r) => r.id)
    const res = await deleteOperationRecords(ids)
    if (res.code === 0) {
      ElMessage.success(`已删除 ${res.data?.deleted ?? ids.length} 条`)
      selectedRows.value = []
      await loadList()
    } else {
      ElMessage.error(res.message || '删除失败')
    }
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  } finally {
    deleting.value = false
  }
}

/** 行内硬删除 */
async function handleDeleteRow(row: OperationRecord) {
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.stockName}」${row.tradeDate} ${row.tradeTime} 的记录吗？删除后不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
    const res = await deleteOperationRecord(row.id)
    if (res.code === 0) {
      ElMessage.success('删除成功')
      await loadList()
    } else {
      ElMessage.error(res.message || '删除失败')
    }
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/* ---- 详情 ---- */
const detailVisible = ref(false)
const detailRow = ref<OperationRecord | null>(null)

function handleViewDetail(row: OperationRecord) {
  detailRow.value = row
  detailVisible.value = true
}

/* ---- 导入 ---- */
const importVisible = ref(false)
const importing = ref(false)
const importFile = ref<File | null>(null)
const uploadRef = ref<UploadInstance>()

function handleFileChange(file: UploadFile) {
  const raw = file.raw
  if (!raw) {
    importFile.value = null
    return
  }
  if (!/\.(xlsx|xls)$/i.test(raw.name)) {
    ElMessage.warning('仅支持 .xlsx / .xls 文件')
    uploadRef.value?.clearFiles()
    importFile.value = null
    return
  }
  importFile.value = raw
}

function handleExceed() {
  ElMessage.warning('一次只能上传一个文件，请先移除已选文件')
}

function resetImport() {
  importFile.value = null
  uploadingClear()
}

function uploadingClear() {
  uploadRef.value?.clearFiles()
}

async function handleImport() {
  if (!importFile.value) {
    ElMessage.warning('请先选择 Excel 文件')
    return
  }
  importing.value = true
  try {
    const res = await importOperationRecords(importFile.value)
    if (res.code === 0 && res.data) {
      ElMessage.success(`导入完成：新增 ${res.data.imported} 条，跳过 ${res.data.skipped} 条`)
      importVisible.value = false
      // 若有日期范围则保持，否则切到导入文件可能覆盖的当天筛选已有数据
      await loadList()
    } else {
      ElMessage.error(res.message || '导入失败')
    }
  } catch {
    /* 错误已由拦截器提示 */
  } finally {
    importing.value = false
  }
}

onMounted(() => {
  loadList()
})
</script>

<style scoped>
.import-hint {
  margin: 0 0 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}
</style>
