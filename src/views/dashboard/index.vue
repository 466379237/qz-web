<!--
 * 持仓看板模块
 * 数据来自 /dashboard/summary 和 /holdings
-->
<template>
  <div v-if="!loading">
    <!-- 统计卡片：从 holdings 汇总财务指标 -->
    <div class="stats-grid">
      <StatCard title="总市值" :value="formatMoney(financialMetrics.totalMarketValue)" change="实时市值" :loading="loading" />
      <StatCard title="总成本" :value="formatMoney(financialMetrics.totalCost)" change="累计投入" :loading="loading" />
      <StatCard
        title="总盈亏"
        :value="financialMetrics.totalPnl >= 0 ? '+' + formatMoney(financialMetrics.totalPnl) : formatMoney(financialMetrics.totalPnl)"
        :change="formatPercent(financialMetrics.pnlRatio)"
        :change-type="financialMetrics.totalPnl >= 0 ? 'up' : 'down'"
        :loading="loading"
      />
      <StatCard title="今日交易" :value="summary?.todayTradeCount ?? 0" :change="'今日交易笔数'" :loading="loading" />
    </div>

    <!-- 持仓明细 -->
    <div class="table-card">
      <div class="table-header">
        <h3 style="font-size: 14px; font-weight: 500;">持仓明细</h3>
        <span class="action-link" @click="handleExportCsv">导出 CSV</span>
      </div>
      <HoldingTable :holdings="holdings" />
      <div class="table-footer">
        <span>显示 1-{{ holdings.length }} / 共 {{ holdings.length }} 条</span>
      </div>
    </div>

    <!-- 股票管理 -->
    <div class="table-card" style="margin-top: 20px;">
      <div class="table-header">
        <h3 style="font-size: 14px; font-weight: 500;">股票管理</h3>
        <el-button size="small" type="primary" @click="showStockCreate">新增股票</el-button>
      </div>

      <!-- 搜索栏 -->
      <div class="stock-search-bar">
        <el-form :model="stockFilters" inline size="small">
          <el-form-item label="股票代码">
            <el-input v-model="stockFilters.stockCode" placeholder="代码" style="width: 120px;" />
          </el-form-item>
          <el-form-item label="股票名称">
            <el-input v-model="stockFilters.stockName" placeholder="名称" style="width: 120px;" />
          </el-form-item>
          <el-form-item label="页签">
            <el-input v-model="stockFilters.tag" placeholder="页签" style="width: 120px;" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="handleStockSearch">查询</el-button>
            <el-button @click="handleStockReset">重置</el-button>
          </el-form-item>
        </el-form>
      </div>

      <StockTable
        :stocks="stockStore.stocks"
        :loading="stockStore.loading"
        @edit="handleStockEdit"
        @delete="handleStockDelete"
      />

      <div class="table-footer">
        <span>共 {{ stockStore.total }} 条</span>
        <el-pagination
          v-model:current-page="stockStore.page"
          v-model:page-size="stockStore.pageSize"
          :total="stockStore.total"
          layout="prev, pager, next"
          small
          @current-change="stockStore.fetchStocks()"
        />
      </div>
    </div>

    <!-- 股票弹窗 -->
    <StockDialog v-model="stockDialogVisible" :stock="editingStock" @confirm="handleStockConfirm" />
  </div>
  <div v-else style="padding: 40px; text-align: center;">
    <el-skeleton :rows="5" animated />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useHoldingStore } from '@/stores/holding'
import { useStockStore } from '@/stores/stock'
import { formatMoney, formatPercent } from '@/utils/format'
import type { StockItem, StockDto } from '@/types'
import StatCard from './StatCard.vue'
import HoldingTable from './HoldingTable.vue'
import StockTable from './StockTable.vue'
import StockDialog from './StockDialog.vue'

// ---------- 持仓相关 ----------
const holdingStore = useHoldingStore()
const loading = ref(true)
const summary = computed(() => holdingStore.summary)
const holdings = computed(() => holdingStore.holdings)

/* 从持仓数据汇总财务指标：总市值、总成本、总盈亏、盈亏率 */
const financialMetrics = computed(() => {
  const list = holdings.value
  if (!list.length) return { totalMarketValue: 0, totalCost: 0, totalPnl: 0, pnlRatio: 0 }
  const totalMarketValue = list.reduce((s, i) => s + i.marketValue, 0)
  const totalCost = list.reduce((s, i) => s + i.totalCost, 0)
  const totalPnl = list.reduce((s, i) => s + i.unrealizedPnl, 0)
  const pnlRatio = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0
  return { totalMarketValue, totalCost, totalPnl, pnlRatio }
})

/* 导出 CSV：将当前持仓数据导出为 CSV 文件 */
function handleExportCsv() {
  const columns = [
    { key: 'stockCode', label: '代码' },
    { key: 'stockName', label: '名称' },
    { key: 'holdingQuantity', label: '数量' },
    { key: 'avgCostPrice', label: '成本价' },
    { key: 'latestPrice', label: '现价' },
    { key: 'marketValue', label: '市值' },
    { key: 'unrealizedPnl', label: '盈亏' },
  ]
  const data = holdings.value.map(h => ({
    ...h,
    avgCostPrice: h.avgCostPrice.toFixed(2),
    latestPrice: h.latestPrice.toFixed(2),
    marketValue: h.marketValue.toFixed(2),
    unrealizedPnl: h.unrealizedPnl.toFixed(2),
  }))
  const header = columns.map(c => c.label).join(',')
  const rows = data.map(row => columns.map(c => row[c.key as keyof typeof row] ?? '').join(','))
  const bom = '\uFEFF'
  const blob = new Blob([bom + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `持仓明细_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(async () => {
  await Promise.all([holdingStore.fetchSummary(), holdingStore.fetchHoldings()])
  loading.value = false
})

// ---------- 股票管理 ----------
const stockStore = useStockStore()
const stockDialogVisible = ref(false)
const editingStock = ref<StockItem | null>(null)

const stockFilters = reactive({
  stockCode: '',
  stockName: '',
  tag: '',
})

/* 查询股票 */
function handleStockSearch() {
  const params: Record<string, any> = {}
  if (stockFilters.stockCode) params.stockCode = stockFilters.stockCode
  if (stockFilters.stockName) params.stockName = stockFilters.stockName
  if (stockFilters.tag) params.tag = stockFilters.tag
  stockStore.setFilters(params)
  stockStore.fetchStocks()
}

/* 重置查询条件 */
function handleStockReset() {
  stockFilters.stockCode = ''
  stockFilters.stockName = ''
  stockFilters.tag = ''
  stockStore.setFilters({})
  stockStore.fetchStocks()
}

/* 打开新增弹窗 */
function showStockCreate() {
  editingStock.value = null
  stockDialogVisible.value = true
}

/* 打开编辑弹窗 */
function handleStockEdit(row: StockItem) {
  editingStock.value = row
  stockDialogVisible.value = true
}

/* 确认新增/编辑 */
async function handleStockConfirm(data: StockDto) {
  try {
    if (editingStock.value) {
      await stockStore.updateStock(editingStock.value.id, data)
      ElMessage.success('更新成功')
    } else {
      await stockStore.createStock(data)
      ElMessage.success('创建成功')
    }
    stockDialogVisible.value = false
  } catch { /* error handled in interceptor */ }
}

/* 删除股票 */
async function handleStockDelete(row: StockItem) {
  try {
    await ElMessageBox.confirm('确定要删除该股票吗？', '确认删除')
    await stockStore.deleteStock(row.id)
    ElMessage.success('删除成功')
  } catch { /* cancelled */ }
}
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}
.table-card {
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
}
.table-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}
.table-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-secondary);
}
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
.stock-search-bar {
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
}
</style>
