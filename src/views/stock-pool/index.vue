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
          <el-button size="small" type="primary" link @click="handleEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>

    <!-- 编辑弹窗 -->
    <template #dialog>
      <EditStockPoolDialog v-model="dialogVisible" :record="editingRecord" @confirm="handleConfirm" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useStockPoolStore } from '@/stores/stockPool'
import { ListPage, SearchBar, BaseTable } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import type { StockPoolItem, StockPoolDto } from '@/types'
import { formatMoney, formatPercent } from '@/utils/format'
import EditStockPoolDialog from './EditStockPoolDialog.vue'

const store = useStockPoolStore()

/** 编辑弹窗 */
const dialogVisible = ref(false)
const editingRecord = ref<StockPoolItem | null>(null)

/** 查询栏字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'stockCode', label: '证券代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '证券名称', type: 'input', width: '150px', placeholder: '股票名称' },
  { prop: 'industry', label: '行业', type: 'input', width: '150px', placeholder: '所属行业' },
]

/** 查询条件 */
const filters = reactive({
  stockCode: '',
  stockName: '',
  industry: '',
})

/** 持股状态 tag 类型映射 */
function statusTagType(status: string): 'success' | 'warning' | 'danger' | 'info' | '' {
  switch (status) {
    case '稳定': return 'success'
    case '紧急': return 'warning'
    case '撤离': return 'danger'
    case '试探': return 'info'
    default: return ''
  }
}

/** 表格列配置（展示 stock_pool 全部字段） */
const columns: ColumnConfig[] = [
  // --- 基本信息 ---
  { prop: 'stockCode', label: '证券代码', width: 100, fixed: true, sortable: 'custom' },
  { prop: 'stockName', label: '证券名称', minWidth: 120, fixed: true, sortable: 'custom' },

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

  // --- 状态 & 元数据 ---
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
  { prop: 'note', label: '备注', minWidth: 150, formatter: (row) => row.note || '-' },
]

/** 查询 */
function handleSearch() {
  store.page = 1
  store.fetchList({
    stockCode: filters.stockCode || undefined,
    stockName: filters.stockName || undefined,
    industry: filters.industry || undefined,
  })
}

/** 重置 */
function handleReset() {
  filters.stockCode = ''
  filters.stockName = ''
  filters.industry = ''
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
function handleAdd() {
  editingRecord.value = null
  dialogVisible.value = true
}

/** 编辑 */
function handleEdit(row: StockPoolItem) {
  editingRecord.value = row
  dialogVisible.value = true
}

/** 删除 */
async function handleDelete(row: StockPoolItem) {
  try {
    await ElMessageBox.confirm(`确定从股池中删除「${row.stockName}」吗？`, '确认删除', { type: 'warning' })
    await store.deleteItem(row.id)
    ElMessage.success('已删除')
  } catch (err: any) {
    if (err?.message) {
      ElMessage.error(err.message || '删除失败')
    }
  }
}

/** 弹窗确认 */
async function handleConfirm(data: StockPoolDto) {
  try {
    if (editingRecord.value) {
      await store.updateItem(editingRecord.value.id, data)
      ElMessage.success('更新成功')
    } else {
      await store.createItem(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
  } catch {
    ElMessage.error('操作失败')
  }
}

onMounted(() => {
  store.fetchList()
})
</script>
