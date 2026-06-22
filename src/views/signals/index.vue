<!--
 * 信号中心模块
 * 仅支持查看和触发（无创建/删除，对齐后端 API）
-->
<template>
  <div>
    <!-- 筛选栏 -->
    <el-card shadow="never" style="margin-bottom: 16px;">
      <el-form :model="filters" inline size="small">
        <el-form-item label="来源">
          <el-input v-model="filters.sourceName" placeholder="来源名称" style="width: 120px;" />
        </el-form-item>
        <el-form-item label="股票代码">
          <el-input v-model="filters.stockCode" placeholder="代码" style="width: 100px;" />
        </el-form-item>
        <el-form-item label="信号类型">
          <el-select v-model="filters.signalType" placeholder="全部" clearable style="width: 100px;">
            <el-option label="买入" value="BUY" />
            <el-option label="卖出" value="SELL" />
            <el-option label="止损" value="STOP_LOSS" />
            <el-option label="止盈" value="TAKE_PROFIT" />
            <el-option label="观望" value="WATCH" />
          </el-select>
        </el-form-item>
        <el-form-item label="时间">
          <el-date-picker v-model="filters.dateRange" type="daterange" range-separator="至" value-format="YYYY-MM-DD" style="width: 220px;" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
        </el-form-item>
      </el-form>
      <!-- 统计概览 -->
      <div style="font-size: 12px; color: var(--text-secondary); margin-top: 8px;">
        <template v-for="(count, name) in sourceStats" :key="name">
          <span style="margin-right: 16px;"><strong style="color: var(--text-primary);">{{ count }}</strong> 条 · {{ name }}</span>
        </template>
      </div>
    </el-card>

    <!-- 表格 -->
    <el-card shadow="never">
      <SignalTable :signals="store.signals" :loading="store.loading" showTrigger @trigger="handleTrigger" />
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 0;">
        <span style="font-size: 12px; color: var(--text-secondary);">
          共 {{ store.total }} 条
          <span class="action-link" style="margin-left: 12px;" @click="handleExportCsv">导出 CSV</span>
        </span>
        <el-pagination v-model:current-page="store.page" v-model:page-size="store.pageSize" :total="store.total" layout="prev, pager, next" small @current-change="store.fetchSignals()" />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useSignalStore } from '@/stores/signal'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { SignalItem } from '@/types'
import SignalTable from './SignalTable.vue'

const store = useSignalStore()
const filters = reactive({
  sourceName: '', stockCode: '', signalType: '',
  dateRange: null as [string, string] | null,
})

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

async function handleTrigger(row: SignalItem) {
  try {
    await ElMessageBox.confirm(`确定触发信号「${row.stockName} ${row.signalType}」吗？`, '触发信号')
    await store.triggerSignal(row.id)
    ElMessage.success('信号已触发')
  } catch { /* cancelled */ }
}

/* 导出 CSV */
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

<style scoped>
.action-link {
  font-size: 12px;
  color: var(--info);
  cursor: pointer;
}
</style>
