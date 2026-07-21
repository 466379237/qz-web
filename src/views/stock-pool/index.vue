<!--
 * 股池管理模块
 * 展示股池中所有股票，支持搜索、新增、编辑、删除
-->
<template>
  <ListPage>
    <!-- 顶部操作栏 -->
    <template #toolbar>
      <el-button type="primary" size="small" @click="handleAdd">+ 新增股池</el-button>
    </template>

    <!-- 查询栏 -->
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <!-- 表格 -->
    <template #table>
      <BaseTable
        :columns="columns"
        :data="store.list"
        :loading="store.loading"
        stripe
        show-actions
        action-width="120"
        :total="store.total"
        :page="store.page"
        :page-size="store.pageSize"
        @page-change="store.page = $event; store.fetchList()"
        @size-change="handleSizeChange"
        @sort-change="store.setSort"
      >
        <!-- 股票评估：用 tag 展示 -->
        <template #col-stockStatus="{ row }">
          <el-tag v-if="row.stockStatus" :type="statusTagType(row.stockStatus)" size="small">
            {{ row.stockStatus }}
          </el-tag>
          <span v-else>持有</span>
        </template>
        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="handleDetail(row)">详情</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <!-- 删除股池确认弹窗 -->
  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />

  <!-- 新增股池弹窗 -->
  <EditDialog
    v-model="createDialogVisible"
    title="新增股池"
    width="500px"
    submit-text="确定"
    :submitting="createSaving"
    @confirm="handleCreateConfirm"
  >
    <template #form>
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="100px" size="small">
        <el-form-item label="证券代码" prop="stockCode">
          <el-input v-model="createForm.stockCode" placeholder="股票代码" />
        </el-form-item>
        <el-form-item label="证券名称" prop="stockName">
          <el-input v-model="createForm.stockName" placeholder="股票名称" />
        </el-form-item>
        <el-form-item label="警戒线(%)" prop="warningLine">
          <el-input-number v-model="createForm.warningLine" :min="0" :max="50" :precision="2" :step="0.5" style="width: 160px;" />
        </el-form-item>
        <el-form-item label="撤离线(%)" prop="withdrawalLine">
          <el-input-number v-model="createForm.withdrawalLine" :min="0" :max="50" :precision="2" :step="0.5" style="width: 160px;" />
        </el-form-item>
        <el-form-item label="持股状态" prop="stockStatus">
          <el-select v-model="createForm.stockStatus" style="width: 140px;">
            <el-option label="持有" value="持有" />
            <el-option label="试探" value="试探" />
            <el-option label="稳定" value="稳定" />
            <el-option label="紧急" value="紧急" />
            <el-option label="撤离" value="撤离" />
          </el-select>
        </el-form-item>
        <el-form-item label="行业" prop="industry">
          <el-input v-model="createForm.industry" placeholder="所属行业" />
        </el-form-item>
        <el-form-item label="股票来源" prop="stockSource">
          <DictSelect dictKey="stock_source" v-model="createForm.stockSource" placeholder="选择股票来源" />
        </el-form-item>
        <el-form-item label="备注" prop="note">
          <el-input v-model="createForm.note" placeholder="备注信息" />
        </el-form-item>
        <el-form-item label="网格交易" prop="gridTrading">
          <DictSelect dictKey="grid_trading" v-model="createForm.gridTrading" placeholder="选择网格交易策略" />
        </el-form-item>
        <el-form-item label="交易策略" prop="tradingStrategy">
          <DictSelect dictKey="trading_strategy" v-model="createForm.tradingStrategy" placeholder="选择交易策略" />
        </el-form-item>
        <el-form-item label="股票锁定" prop="stockLock">
          <el-input-number v-model="createForm.stockLock" :min="0" style="width: 160px;" placeholder="与金额锁定二选一" />
        </el-form-item>
        <el-form-item label="金额锁定" prop="amountLock">
          <el-input-number v-model="createForm.amountLock" :min="0" :precision="2" :step="100" style="width: 160px;" placeholder="与股票锁定二选一" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useStockPoolStore } from '@/stores/stockPool'
import { ListPage, SearchBar, BaseTable, ConfirmDialog, EditDialog } from '@/components/base'
import DictSelect from '@/components/base/DictSelect.vue'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import type { StockPoolItem } from '@/types'
import { formatMoney, formatPercent } from '@/utils/format'
import { getCachedDictOptions } from '@/composables/useDataDict'

const router = useRouter()

const store = useStockPoolStore()

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'stockCode', label: '证券代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', width: '150px', placeholder: '股票名称' },
  { prop: 'industry', label: '行业', type: 'input', width: '150px', placeholder: '所属行业' },
  { prop: 'stockSource', label: '股票来源', type: 'select', width: '140px', placeholder: '股票来源', dictKey: 'stock_source' },
]

/** 查询条件 */
const filters = reactive({
  stockCode: '',
  stockName: '',
  industry: '',
  stockSource: '',
})

/** 持股状态 tag 类型映射 */
function statusTagType(status: string): 'success' | 'warning' | 'danger' | 'info' | '' {
  switch (status) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '欠缺': return 'danger'
    case '试探': return 'info'
    default: return ''
  }
}

/** 表格列配置（展示 stock_pool 全部字段） */
const columns: ColumnConfig[] = [
  // --- 基本信息 ---
  { prop: 'stockCode', label: '证券代码', width: 100, fixed: true, sortable: 'custom' },
  { prop: 'stockName', label: '证券名称', minWidth: 120, fixed: true, sortable: 'custom' },
  { prop: 'version', label: '本轮次数', width: 90, align: 'center',
    formatter: (row) => (row.version ?? 0) + 1 },

  // --- 持仓数据 ---
  { prop: 'quantity', label: '持仓数量', width: 90, align: 'right',
    formatter: (row) => row.quantity ?? '-', sortable: 'custom' },
  { prop: 'costPrice', label: '成本价', width: 100, align: 'right',
    formatter: (row) => formatMoney(row.costPrice), sortable: 'custom' },
  { prop: 'latestPrice', label: '最新价', width: 100, align: 'right',
    formatter: (row) => formatMoney(row.latestPrice), sortable: 'custom' },
  { prop: 'marketValue', label: '市值', width: 120, align: 'right',
    formatter: (row) => formatMoney(row.marketValue), sortable: 'custom' },

  // --- 盈亏指标 ---
  {
    prop: 'unrealizedPnl', label: '盈亏', width: 130, align: 'right', sortable: 'custom',
    formatter: (row) => {
      if (row.unrealizedPnl == null) return '-'
      const pnlStr = formatMoney(row.unrealizedPnl)
      const ratioStr = row.pnlRatio != null ? `(${formatPercent(row.pnlRatio)})` : ''
      return `${pnlStr} ${ratioStr}`
    }
  },
  { prop: 'highestProfit', label: '最高盈利', width: 110, align: 'right',
    formatter: (row) => row.highestProfit != null ? formatMoney(row.highestProfit) : '-', sortable: 'custom' },
  { prop: 'currentDrawdown', label: '当前跌落', width: 100, align: 'right',
    formatter: (row) => row.currentDrawdown != null ? `${row.currentDrawdown}%` : '-', sortable: 'custom' },
  { prop: 'highestPrice', label: '最高价', width: 100, align: 'right',
    formatter: (row) => formatMoney(row.highestPrice), sortable: 'custom' },

  // --- 风控配置 ---
  { prop: 'warningLine', label: '警戒线(%)', width: 100, align: 'right',
    formatter: (row) => row.warningLine ? `${row.warningLine}%` : '-', sortable: 'custom' },
  { prop: 'withdrawalLine', label: '撤离线(%)', width: 100, align: 'right',
    formatter: (row) => row.withdrawalLine ? `${row.withdrawalLine}%` : '-', sortable: 'custom' },

  // --- 风控价格 ---
  { prop: 'warningPrice', label: '警戒价格', width: 110, align: 'right',
    formatter: (row) => row.warningPrice ? formatMoney(row.warningPrice) + '/股' : '-', sortable: 'custom' },
  { prop: 'withdrawalPrice', label: '撤离价格', width: 110, align: 'right',
    formatter: (row) => row.withdrawalPrice ? formatMoney(row.withdrawalPrice) + '/股' : '-', sortable: 'custom' },

  // --- 状态 & 元数据 ---
  { prop: 'stockSource', label: '股票来源', width: 100,
    formatter: (row) => {
      if (!row.stockSource) return '-'
      const opts = getCachedDictOptions('stock_source')
      const found = opts.find(o => o.value === row.stockSource)
      return found ? found.label : row.stockSource
    }
  },
  { prop: 'stockStatus', label: '股票评估', width: 90, sortable: 'custom' },
  {
    prop: 'dangerLevel', label: '危险等级', width: 90, sortable: 'custom',
    formatter: (row) => {
      if (row.dangerLevel === 'danger') return '危险⚠'
      if (row.dangerLevel === 'warning') return '注意'
      return '安全'
    }
  },
  { prop: 'industry', label: '行业', width: 100, sortable: 'custom' },
  { prop: 'note', label: '备注', minWidth: 150, formatter: (row) => row.remark || row.note || '-' },
  // --- 交易策略 ---
  { prop: 'gridTrading', label: '网格交易', width: 90, dictKey: 'grid_trading' },
  { prop: 'tradingStrategy', label: '交易策略', width: 90, dictKey: 'trading_strategy' },
]

/** 查询 */
function handleSearch() {
  store.page = 1
  store.fetchList({
    stockCode: filters.stockCode || undefined,
    stockName: filters.stockName || undefined,
    industry: filters.industry || undefined,
    stockSource: filters.stockSource || undefined,
  })
}

/** 重置 */
function handleReset() {
  filters.stockCode = ''
  filters.stockName = ''
  filters.industry = ''
  filters.stockSource = ''
  store.page = 1
  store.fetchList()
}

/** 每页条数变化 */
function handleSizeChange(size: number) {
  store.pageSize = size
  store.page = 1
  store.fetchList()
}

/** 新增 */
const createDialogVisible = ref(false)
const createForm = reactive({
  stockCode: '',
  stockName: '',
  warningLine: undefined as number | undefined,
  withdrawalLine: undefined as number | undefined,
  stockStatus: '持有',
  industry: '',
  stockSource: '',
  note: '',
  gridTrading: '',
  tradingStrategy: '',
  stockLock: undefined as number | undefined,
  amountLock: undefined as number | undefined,
})

/* 股票锁定与金额锁定互斥（新增弹窗） */
watch(() => createForm.stockLock, (val) => {
  if (val && val > 0) {
    createForm.amountLock = undefined
  }
})
watch(() => createForm.amountLock, (val) => {
  if (val && val > 0) {
    createForm.stockLock = undefined
  }
})

const createSaving = ref(false)
const createFormRef = ref()

const createRules = {
  stockCode: [{ required: true, message: '请输入证券代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入证券名称', trigger: 'blur' }],
}

function handleAdd() {
  createForm.stockCode = ''
  createForm.stockName = ''
  createForm.warningLine = undefined
  createForm.withdrawalLine = undefined
  createForm.stockStatus = '持有'
  createForm.industry = ''
  createForm.stockSource = ''
  createForm.note = ''
  createForm.gridTrading = ''
  createForm.tradingStrategy = ''
  createForm.stockLock = undefined
  createForm.amountLock = undefined
  createDialogVisible.value = true
}

async function handleCreateConfirm() {
  const valid = await createFormRef.value?.validate().catch(() => false)
  if (!valid) return
  createSaving.value = true
  try {
    await store.createItem({
      stockCode: createForm.stockCode,
      stockName: createForm.stockName,
      warningLine: createForm.warningLine,
      withdrawalLine: createForm.withdrawalLine,
      stockStatus: createForm.stockStatus,
      industry: createForm.industry || undefined,
      stockSource: createForm.stockSource || undefined,
      note: createForm.note || undefined,
      gridTrading: createForm.gridTrading || undefined,
      tradingStrategy: createForm.tradingStrategy || undefined,
      stockLock: createForm.stockLock,
      amountLock: createForm.amountLock,
    })
    ElMessage.success('创建成功')
    createDialogVisible.value = false
  } catch {
    ElMessage.error('创建失败')
  } finally {
    createSaving.value = false
  }
}

/** 详情跳转 */
function handleDetail(row: StockPoolItem) {
  router.push({ name: 'StockPoolDetail', query: { stockCode: row.stockCode } })
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<StockPoolItem | null>(null)
const deleteMessage = ref('')

function handleDelete(row: StockPoolItem) {
  deleteTarget.value = row
  deleteMessage.value = `确定从股池中删除「${row.stockName}」吗？`
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await store.deleteItem(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

onMounted(() => {
  store.fetchList()
})
</script>
