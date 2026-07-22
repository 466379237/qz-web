<!--
 * StockPickerDialog 股池选择弹出框组件
 * 组合 SearchBar + BaseTable 实现，支持弹出框内搜索、列表浏览、分页、单选
 * 标题和列配置均可自定义
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    :width="width"
    :draggable="true"
    :resizable="true"
    :close-on-click-modal="false"
    destroy-on-close
    @close="handleCancel"
  >
    <!-- 搜索栏 -->
    <SearchBar
      :model="filters"
      :fields="searchFields"
      show-search
      show-reset
      class="dialog-toolbar"
      @search="handleSearch"
      @reset="handleReset"
    />

    <!-- 列表 + 分页 -->
    <BaseTable
      :columns="resolvedColumns"
      :data="list"
      :loading="loading"
      :page="page"
      :page-size="pageSize"
      :total="total"
      show-selection
      show-index
      show-pagination
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @selection-change="handleSelectionChange"
    />

    <!-- 底部按钮 -->
    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" :disabled="!selectedRow" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { getStockPoolList } from '@/api/stockPool'
import { SearchBar, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base/types'
import type { StockPoolItem } from '@/types'

/**
 * StockPickerDialog 股池选择弹出框组件
 * @prop modelValue - 弹窗开关（v-model）
 * @prop title - 弹窗标题，默认 '选择股票'
 * @prop width - 弹窗宽度，默认 '650px'
 * @prop columns - 表格列配置，默认显示股票代码/名称/行业/持仓/盈亏率
 * @prop searchPlaceholder - 搜索框占位文本，默认 '搜索股票名称或代码'
 * @emit update:modelValue - 弹窗开关变化
 * @emit confirm - 确认选择，返回 { stockCode, stockName }
 * @emit cancel - 取消
 */
const props = withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  width?: string
  columns?: ColumnConfig[]
  searchPlaceholder?: string
}>(), {
  title: '选择股票',
  width: '650px',
  searchPlaceholder: '搜索股票名称或代码',
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [value: { stockCode: string; stockName: string }]
  cancel: []
}>()

/* ==================== 列配置 ==================== */

const defaultColumns: ColumnConfig[] = [
  { prop: 'stockCode', label: '股票代码', width: 100 },
  { prop: 'stockName', label: '股票名称', width: 120 },
  { prop: 'industry', label: '行业', width: 100 },
  { prop: 'quantity', label: '持仓', width: 80, formatter: (r: any) => r.quantity ?? '-' },
  { prop: 'pnlRatio', label: '盈亏率', width: 80, formatter: (r: any) => r.pnlRatio != null ? `${r.pnlRatio}%` : '-' },
]

const resolvedColumns = computed(() => props.columns || defaultColumns)

/* ==================== 数据加载 ==================== */

const list = ref<StockPoolItem[]>([])
const total = ref(0)
const loading = ref(false)

async function loadData() {
  loading.value = true
  try {
    const res = await getStockPoolList({
      page: page.value,
      pageSize: pageSize.value,
      stockCode: filters.value.keyword || undefined,
      stockName: filters.value.keyword || undefined,
    })
    list.value = res.data?.list || []
    total.value = res.data?.total || 0
  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

/* ==================== 搜索栏配置 ==================== */

const filters = ref({ keyword: '', searchQuery: '' })

const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '搜索', type: 'input', placeholder: props.searchPlaceholder, width: '200px' },
]

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
  page.value = 1
  loadData()
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
  page.value = 1
  loadData()
}

/* ==================== 筛选 & 分页 ==================== */

const page = ref(1)
const pageSize = ref(10)

function handlePageChange(p: number) {
  page.value = p
  loadData()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadData()
}

/* ==================== 选中逻辑 ==================== */

const selectedRow = ref<StockPoolItem | null>(null)

/** 单选：勾选变化时选中唯一行 */
function handleSelectionChange(rows: any[]) {
  selectedRow.value = rows.length > 0 ? (rows[rows.length - 1] as StockPoolItem) : null
}

/* ==================== 弹窗事件 ==================== */

function handleConfirm() {
  if (selectedRow.value) {
    emit('confirm', {
      stockCode: selectedRow.value.stockCode,
      stockName: selectedRow.value.stockName,
    })
  }
  emit('update:modelValue', false)
}

function handleCancel() {
  emit('cancel')
  emit('update:modelValue', false)
}

/** 打开弹窗时重置状态并加载数据 */
watch(() => props.modelValue, (v) => {
  if (v) {
    selectedRow.value = null
    filters.value = { keyword: '', searchQuery: '' }
    page.value = 1
    loadData()
  }
})
</script>

<style scoped>
</style>