<!--
 * 关注股票列表
 * 展示测评后加入的关注股；支持查看详情、删除；右上角进入股票测评
-->
<template>
  <ListPage title="关注股票">
    <template #toolbar>
      <el-button type="primary" size="small" @click="goEvaluate">股票测评</el-button>
      <el-button
        type="warning"
        size="small"
        :disabled="!selectedRows.length"
        :loading="addingEm"
        @click="handleAddToEmFavorites"
      >
        添加自选
      </el-button>
    </template>

    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset" />
    </template>

    <template #table>
      <BaseTable
        ref="tableRef"
        :columns="columns"
        :data="pagedList"
        :loading="loading"
        stripe
        show-selection
        show-actions
        :action-width="140"
        :total="filteredList.length"
        :page="page"
        :page-size="pageSize"
        @selection-change="handleSelectionChange"
        @page-change="page = $event"
        @size-change="handleSizeChange"
      >
        <template #col-stockName="{ row }">
          <span class="stock-cell">
            <el-link type="primary" :underline="false" @click="goStockDetail(row.stockCode)">{{ row.stockName }}</el-link>
            <span class="stock-code">{{ row.stockCode }}</span>
          </span>
        </template>
        <template #col-watchLevel="{ row }">
          <el-tag v-if="row.watchLevel" size="small" :type="watchLevelTagType(row.watchLevel)">
            {{ watchLevelLabel(row.watchLevel) }}
          </el-tag>
          <span v-else>-</span>
        </template>
        <template #col-watchScore="{ row }">
          <span :class="['score-cell', scoreClass(Number(row.watchScore))]">
            {{ row.watchScore != null ? Number(row.watchScore) : '-' }}
          </span>
        </template>
        <template #col-aiSummary="{ row }">
          <el-tooltip v-if="row.aiSummary" :content="row.aiSummary" placement="top" :show-after="400">
            <span class="ai-summary-cell">{{ row.aiSummary }}</span>
          </el-tooltip>
          <span v-else>-</span>
        </template>
        <!-- 关注/持有原因：展示该股「符合」的评估条件，过多默认收起可展开 -->
        <template #col-assessmentMet="{ row }">
          <template v-if="reasonList(row).length">
            <el-tag v-for="reason in displayReasons(row)" :key="reason" size="small" style="margin-right: 4px; margin-bottom: 2px;">
              {{ reason }}
            </el-tag>
            <el-button
              v-if="reasonList(row).length > REASON_PREVIEW"
              size="small"
              link
              type="primary"
              @click.stop="toggleReasons(row.stockCode)"
            >{{ isReasonExpanded(row.stockCode) ? '收起' : '展开' }}</el-button>
          </template>
          <span v-else>-</span>
        </template>
        <template #col-createdAt="{ row }">
          {{ formatDateTime(row.createdAt) }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="goStockDetail(row.stockCode)">查看</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>
  </ListPage>

  <ConfirmDialog
    v-model="deleteDialogVisible"
    title="确认删除"
    :message="deleteMessage"
    confirm-text="删除"
    @confirm="handleDeleteConfirm"
  />
</template>

<script setup lang="ts">
defineOptions({ name: 'InvestmentStocks' })

import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import { getWatchlist, deleteWatchlist, addStocksToEmFavorites } from '@/api/watchlist'
import type { WatchlistItem } from '@/types'
import { useGoStockDetail } from '@/utils/stockLink'
import { formatDateTime } from '@/utils/format'

const router = useRouter()

/** 跳转股池详情页（点击股票名称 / 「查看」） */
const goStockDetail = useGoStockDetail()

const loading = ref(false)
const list = ref<WatchlistItem[]>([])
const page = ref(1)
const pageSize = ref(10)

/** 表格实例（BaseTable 暴露 clearSelection 供操作后清空勾选） */
const tableRef = ref<{ clearSelection?: () => void } | null>(null)

/** 勾选的行（多选） */
const selectedRows = ref<WatchlistItem[]>([])

/** 批量添加自选中：loading 防重复提交 */
const addingEm = ref(false)

const filters = reactive({
  stockCode: '',
  stockName: '',
  status: '',
  watchLevel: '',
})

const searchFields: FieldConfig[] = [
  { prop: 'stockCode', label: '股票代码', type: 'input', width: '150px', placeholder: '股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', width: '150px', placeholder: '股票名称' },
  {
    prop: 'status',
    label: '状态',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '留意关注', value: 'WATCHING' },
      { label: '持有', value: 'HOLDING' },
      { label: '过去持有', value: 'PAST_HOLDING' },
    ],
  },
  {
    prop: 'watchLevel',
    label: '关注级别',
    type: 'select',
    width: '140px',
    placeholder: '全部',
    clearable: true,
    options: [
      { label: '积极关注', value: 'ACTIVE' },
      { label: '普通关注', value: 'NORMAL' },
      { label: '谨慎关注', value: 'CAUTION' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'stockName', label: '股票名称', minWidth: 140 },
  { prop: 'watchLevel', label: '关注级别', width: 100 },
  { prop: 'watchScore', label: '积分', width: 70 },
  { prop: 'aiSummary', label: 'AI摘要', minWidth: 200 },
  { prop: 'assessmentMet', label: '关注/持有原因', minWidth: 180 },
  { prop: 'createdAt', label: '加入时间', width: 170 },
]

const filteredList = computed(() => {
  const code = filters.stockCode.trim().toLowerCase()
  const name = filters.stockName.trim().toLowerCase()
  const status = filters.status
  const watchLevel = filters.watchLevel
  return list.value.filter((item) => {
    if (code && !String(item.stockCode || '').toLowerCase().includes(code)) return false
    if (name && !String(item.stockName || '').toLowerCase().includes(name)) return false
    if (status && item.status !== status) return false
    if (watchLevel && item.watchLevel !== watchLevel) return false
    return true
  })
})

const pagedList = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

/** 关注级别文案 */
function watchLevelLabel(level?: string) {
  if (level === 'ACTIVE') return '积极关注'
  if (level === 'CAUTION') return '谨慎关注'
  return '普通关注'
}

/** 关注级别标签着色 */
function watchLevelTagType(level?: string) {
  if (level === 'ACTIVE') return 'success'
  if (level === 'CAUTION') return 'warning'
  return 'info'
}

/* ---------- 关注/持有原因（符合条件）展示与收起 ---------- */

/** 收起时默认展示的原因条数 */
const REASON_PREVIEW = 3
/** 已展开原因的股票代码集合（默认收起，各股独立记忆，与股票池板块一致） */
const expandedReasons = reactive(new Set<string>())

/** 该股「符合」原因标签数组（兜底空数组） */
function reasonList(row: WatchlistItem): string[] {
  return (row.assessmentMet || []).map(m => m.label)
}

/** 是否已展开原因 */
function isReasonExpanded(stockCode: string): boolean {
  return expandedReasons.has(stockCode)
}

/** 切换展开/收起 */
function toggleReasons(stockCode: string): void {
  expandedReasons.has(stockCode) ? expandedReasons.delete(stockCode) : expandedReasons.add(stockCode)
}

/** 当前展示的原因：收起时仅前 REASON_PREVIEW 条，展开时全部 */
function displayReasons(row: WatchlistItem): string[] {
  const all = reasonList(row)
  return isReasonExpanded(row.stockCode) ? all : all.slice(0, REASON_PREVIEW)
}

/** 积分颜色：正数红（看多偏好）、负数绿（走弱）、零中性，沿用 A 股红上绿下直觉 */
function scoreClass(score: number) {
  if (score > 0) return 'score-cell--pos'
  if (score < 0) return 'score-cell--neg'
  return ''
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getWatchlist()
    list.value = Array.isArray(res.data) ? res.data : []
  } catch {
    list.value = []
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
}

function handleReset() {
  filters.stockCode = ''
  filters.stockName = ''
  filters.status = ''
  filters.watchLevel = ''
  page.value = 1
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

function goEvaluate() {
  router.push({ name: 'InvestmentStockEvaluate' })
}

/** 多选变化：记录当前勾选的行 */
function handleSelectionChange(rows: any[]) {
  selectedRows.value = rows
}

/** 批量添加自选：将勾选的股票加入东方财富自选（公共接口 POST /api/v1/mx/self-select） */
async function handleAddToEmFavorites() {
  const stocks = selectedRows.value.map((r) => ({ code: r.stockCode, name: r.stockName || '' }))
  if (!stocks.length) return
  addingEm.value = true
  try {
    const res = await addStocksToEmFavorites(stocks)
    const data = res.data
    if (data.failCount === 0) {
      ElMessage.success(`已将 ${data.total} 只股票添加到东方财富自选`)
    } else {
      // 部分失败：汇总失败股票及原因提示（最多展示前 3 只，避免提示过长）
      const failedNames = data.results
        .filter((item) => !item.success)
        .map((item) => `${item.name || item.code}：${item.message}`)
      ElMessage.warning(`成功 ${data.successCount} 只，失败 ${data.failCount} 只` + (failedNames.length ? `：${failedNames.slice(0, 3).join('；')}` : ''))
    }
  } catch {
    /* 拦截器已提示 */
  } finally {
    addingEm.value = false
    // 操作完成后清空勾选（el-table 会联动触发 selection-change 清空 selectedRows）
    tableRef.value?.clearSelection?.()
  }
}

const deleteDialogVisible = ref(false)
const deleteTarget = ref<WatchlistItem | null>(null)
const deleteMessage = computed(() => {
  const row = deleteTarget.value
  if (!row) return '确认删除该关注股票？'
  return `确认删除关注「${row.stockName}（${row.stockCode}）」？`
})

function handleDelete(row: WatchlistItem) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  const row = deleteTarget.value
  if (!row) return
  try {
    await deleteWatchlist(row.id)
    ElMessage.success('已删除')
    await fetchList()
  } catch {
    /* 拦截器已提示 */
  } finally {
    deleteDialogVisible.value = false
    deleteTarget.value = null
  }
}

onMounted(() => {
  fetchList()
})
</script>

<style scoped>
.ai-summary-cell {
  display: inline-block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

/* 关注积分：正数红 / 负数绿 / 零中性（沿用 A 股红上绿下直觉） */
.score-cell--pos {
  color: var(--rise, #f56c6c);
  font-weight: 600;
}
.score-cell--neg {
  color: var(--fall, #67c23a);
}
</style>
