<!--
 * 交易流水模块
 * 使用基础组件：SearchBar 查询栏、ListPage 页面骨架、BaseTable 表格、EditDialog 弹窗
-->
<template>
  <ListPage
    :total="store.total"
    :page="store.page"
    show-export
    @export="handleExportCsv"
    @page-change="onPageChange"
  >
    <!-- 查询栏 -->
    <template #search>
      <SearchBar
        :model="filters"
        :fields="searchFields"
        @search="handleSearch"
        @reset="handleReset"
      >
        <!-- 来源筛选占位 -->
        <template #field-source>
          <el-select disabled placeholder="暂无数据" style="width: 100px;" />
        </template>

        <!-- 右侧新增按钮 -->
        <template #extra>
          <el-button type="primary" size="small" @click="showCreate">新增交易</el-button>
        </template>
      </SearchBar>
    </template>

    <!-- 表格区域 -->
    <template #table>
      <TradeTable :trades="store.trades" :loading="store.loading" showActions @edit="handleEdit" @delete="handleDelete" />
    </template>

    <!-- 弹窗 -->
    <template #dialog>
      <TradeFormDialog v-model="dialogVisible" :trade="editingTrade" @confirm="handleConfirm" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useTradeStore } from '@/stores/trade'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { TradeItem, TradeDto } from '@/types'
import type { FieldConfig } from '@/components/base'
import { ListPage, SearchBar } from '@/components/base'
import TradeTable from './TradeTable.vue'
import TradeFormDialog from './TradeFormDialog.vue'

const store = useTradeStore()
const dialogVisible = ref(false)
const editingTrade = ref<TradeItem | null>(null)

/* 筛选字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'dateRange', label: '时间范围', type: 'dateRange', width: '220px' },
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '代码', width: '100px' },
  { prop: 'direction', label: '方向', type: 'select', options: [
    { label: '买入', value: 'BUY' },
    { label: '卖出', value: 'SELL' },
  ], width: '90px' },
  /* 来源筛选用插槽覆盖，因为后端暂无数据 */
  { prop: 'source', label: '来源', type: 'select' },
]

const filters = reactive({
  dateRange: null as [string, string] | null,
  stockCode: '',
  direction: '' as string,
})

onMounted(() => store.fetchTrades())

/** 分页切换 */
function onPageChange(page: number) {
  store.page = page
  store.fetchTrades()
}

function handleSearch() {
  const params: Record<string, any> = {}
  if (filters.stockCode) params.stockCode = filters.stockCode
  if (filters.direction) params.direction = filters.direction
  if (filters.dateRange) {
    params.startDate = filters.dateRange[0]
    params.endDate = filters.dateRange[1]
  }
  store.setFilters(params)
  store.fetchTrades()
}

function handleReset() {
  filters.dateRange = null
  filters.stockCode = ''
  filters.direction = ''
  store.setFilters({})
  store.fetchTrades()
}

function showCreate() {
  editingTrade.value = null
  dialogVisible.value = true
}

function handleEdit(row: TradeItem) {
  editingTrade.value = row
  dialogVisible.value = true
}

async function handleConfirm(data: TradeDto) {
  try {
    if (editingTrade.value) {
      await store.updateTrade(editingTrade.value.id, data)
      ElMessage.success('更新成功')
    } else {
      await store.createTrade(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
  } catch { /* error handled in interceptor */ }
}

async function handleDelete(row: TradeItem) {
  try {
    await ElMessageBox.confirm('确定要删除该交易记录吗？', '确认删除')
    await store.deleteTrade(row.id)
    ElMessage.success('删除成功')
  } catch { /* cancelled */ }
}

/* 导出 CSV */
function handleExportCsv() {
  const columns = [
    { key: 'tradeDate', label: '时间' },
    { key: 'stockCode', label: '代码' },
    { key: 'stockName', label: '名称' },
    { key: 'direction', label: '方向' },
    { key: 'quantity', label: '数量' },
    { key: 'price', label: '价格' },
    { key: 'amount', label: '金额' },
  ]
  const data = store.trades.map(t => ({
    ...t,
    direction: t.direction === 'BUY' ? '买入' : '卖出',
    tradeDate: new Date(t.tradeDate).toLocaleString('zh-CN'),
    price: t.price.toFixed(2),
    amount: t.amount.toFixed(2),
  }))
  const header = columns.map(c => c.label).join(',')
  const rows = data.map(row => columns.map(c => String(row[c.key as keyof typeof row] ?? '')).join(','))
  const bom = '\uFEFF'
  const blob = new Blob([bom + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `交易流水_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>
