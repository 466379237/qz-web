<!--
 * 信号中心模块
 * 使用基础组件：SearchBar 查询栏、ListPage 页面骨架、BaseTable 表格（SignalTable）
 * 仅支持查看和触发（无创建/删除，对齐后端 API）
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
        <!-- 统计概览（查询栏底部） -->
        <template #bottom>
          <div style="font-size: 12px; color: var(--text-secondary); margin-top: 8px;">
            <template v-for="(count, name) in sourceStats" :key="name">
              <span style="margin-right: 16px;"><strong style="color: var(--text-primary);">{{ count }}</strong> 条 · {{ name }}</span>
            </template>
          </div>
        </template>
      </SearchBar>
    </template>

    <!-- 表格区域 -->
    <template #table>
      <SignalTable :signals="store.signals" :loading="store.loading" showTrigger @trigger="handleTrigger" />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
import { reactive, computed, onMounted } from 'vue'
import { useSignalStore } from '@/stores/signal'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { SignalItem } from '@/types'
import type { FieldConfig } from '@/components/base'
import { ListPage, SearchBar } from '@/components/base'
import SignalTable from './SignalTable.vue'

const store = useSignalStore()

/* 筛选字段配置 */
const searchFields: FieldConfig[] = [
  { prop: 'sourceName', label: '来源', type: 'input', placeholder: '来源名称', width: '120px' },
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '代码', width: '100px' },
  { prop: 'signalType', label: '信号类型', type: 'select', options: [
    { label: '买入', value: 'BUY' },
    { label: '卖出', value: 'SELL' },
    { label: '止损', value: 'STOP_LOSS' },
    { label: '止盈', value: 'TAKE_PROFIT' },
    { label: '观望', value: 'WATCH' },
  ], clearable: true, width: '100px' },
  { prop: 'dateRange', label: '时间', type: 'dateRange', width: '220px' },
]

const filters = reactive({
  sourceName: '',
  stockCode: '',
  signalType: '' as string,
  dateRange: null as [string, string] | null,
})

/* 来源统计概览 */
const sourceStats = computed(() => {
  const stats: Record<string, number> = {}
  store.signals.forEach(s => {
    stats[s.sourceName] = (stats[s.sourceName] || 0) + 1
  })
  return stats
})

onMounted(() => {
  store.fetchSignals()
  store.fetchSources()
})

/** 分页切换 */
function onPageChange(page: number) {
  store.page = page
  store.fetchSignals()
}

/** 执行查询 */
function handleSearch() {
  const params: Record<string, any> = {}
  if (filters.sourceName) params.sourceName = filters.sourceName
  if (filters.stockCode) params.stockCode = filters.stockCode
  if (filters.signalType) params.signalType = filters.signalType
  if (filters.dateRange) {
    params.startDate = filters.dateRange[0]
    params.endDate = filters.dateRange[1]
  }
  store.fetchSignals(params)
}

/** 重置筛选 */
function handleReset() {
  filters.sourceName = ''
  filters.stockCode = ''
  filters.signalType = ''
  filters.dateRange = null
  store.fetchSignals()
}

/** 触发信号确认 */
async function handleTrigger(row: SignalItem) {
  try {
    await ElMessageBox.confirm(`确定触发信号「${row.stockName} ${row.signalType}」吗？`, '触发信号')
    await store.triggerSignal(row.id)
    ElMessage.success('信号已触发')
  } catch { /* cancelled */ }
}

/** 导出 CSV（保留原有逻辑不变） */
function handleExportCsv() {
  const signalTypeMap: Record<string, string> = { BUY: '买入', SELL: '卖出', STOP_LOSS: '止损', TAKE_PROFIT: '止盈', WATCH: '观望' }
  const signalStatusMap: Record<string, string> = { ACTIVE: '活跃', TRIGGERED: '已触发', EXPIRED: '已过期' }
  const columns = [
    { key: 'createdAt', label: '时间' },
    { key: 'sourceName', label: '来源' },
    { key: 'stockCode', label: '代码' },
    { key: 'stockName', label: '名称' },
    { key: 'signalType', label: '信号' },
    { key: 'triggerPrice', label: '触发价' },
    { key: 'status', label: '状态' },
  ]
  const data = store.signals.map(s => ({
    ...s,
    createdAt: new Date(s.createdAt).toLocaleString('zh-CN'),
    signalType: signalTypeMap[s.signalType] || s.signalType,
    status: signalStatusMap[s.status] || s.status,
    triggerPrice: s.triggerPrice ? s.triggerPrice.toFixed(2) : '-',
  }))
  const header = columns.map(c => c.label).join(',')
  const rows = data.map(row => columns.map(c => String(row[c.key as keyof typeof row] ?? '')).join(','))
  const bom = '\uFEFF'
  const blob = new Blob([bom + header + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `信号中心_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>
