<!--
 * 交易流水模块
 * 支持筛选、分页、创建/编辑/删除
-->
<template>
  <div>
    <!-- 筛选栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <el-form :model="filters" inline size="small">
        <el-form-item label="时间范围">
          <el-date-picker v-model="filters.dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" style="width: 220px;" />
        </el-form-item>
        <el-form-item label="股票代码">
          <el-input v-model="filters.stockCode" placeholder="代码" style="width: 100px;" />
        </el-form-item>
        <el-form-item label="方向">
          <el-select v-model="filters.direction" placeholder="全部" clearable style="width: 90px;">
            <el-option label="买入" value="BUY" />
            <el-option label="卖出" value="SELL" />
          </el-select>
        </el-form-item>
        <!-- 来源筛选（UI 占位，后端暂无数据） -->
        <el-form-item label="来源">
          <el-select disabled placeholder="暂无数据" style="width: 100px;" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
        <el-form-item style="margin-left: auto;">
          <el-button type="primary" @click="showCreate">新增交易</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 表格 -->
    <el-card shadow="never">
      <TradeTable :trades="store.trades" :loading="store.loading" showActions @edit="handleEdit" @delete="handleDelete" />
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 0;">
        <span style="font-size: 12px; color: var(--text-secondary);">
          共 {{ store.total }} 条
          <span class="action-link" style="margin-left: 12px;" @click="handleExportCsv">导出 CSV</span>
        </span>
        <el-pagination
          v-model:current-page="store.page"
          v-model:page-size="store.pageSize"
          :total="store.total"
          layout="prev, pager, next"
          small
          @current-change="store.fetchTrades()"
        />
      </div>
    </el-card>

    <!-- 创建/编辑弹窗 -->
    <TradeFormDialog v-model="dialogVisible" :trade="editingTrade" @confirm="handleConfirm" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useTradeStore } from '@/stores/trade'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { TradeItem, TradeDto } from '@/types'
import TradeTable from './TradeTable.vue'
import TradeFormDialog from './TradeFormDialog.vue'

const store = useTradeStore()
const dialogVisible = ref(false)
const editingTrade = ref<TradeItem | null>(null)

const filters = reactive({
  dateRange: null as [string, string] | null,
  stockCode: '',
  direction: '' as string,
})

onMounted(() => store.fetchTrades())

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

<style scoped>
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
</style>
