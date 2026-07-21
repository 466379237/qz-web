<!--
 * DictPickerDialog 数据字典弹出框选择组件
 * 组合 SearchBar + BaseTable 实现，支持弹出框内搜索、列表浏览、分页、单选/多选
 * 使用场景：当字典项较多时，替代 DictSelect 下拉选择器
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
    <!-- 搜索栏：使用 SearchBar 组件 -->
    <SearchBar
      :model="filters"
      :fields="searchFields"
      show-search
      show-reset
      class="dialog-toolbar-SearchBar"
      @search="handleSearch"
      @reset="handleReset"
    />

    <!-- 列表 + 分页：使用 BaseTable 组件 -->
    <BaseTable
      :columns="columns"
      :data="list"
      :loading="loading"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :show-selection="multiple"
      :row-click="multiple ? undefined : handleRowClick"
      show-index
      show-pagination
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @selection-change="handleSelectionChange"
    />

    <!-- 底部按钮 -->
    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" :disabled="!hasSelection" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { getDataDicts } from '@/api/dataDict'
import { SearchBar, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base/types'

/**
 * DictPickerDialog 数据字典弹出框选择组件
 * @prop modelValue - 弹窗开关（v-model）
 * @prop dictKey - 数据字典 Key（必填）
 * @prop title - 弹窗标题，默认 '请选择'
 * @prop multiple - 是否多选，默认 false
 * @prop width - 弹窗宽度，默认 '650px'
 * @emit update:modelValue - 弹窗开关变化
 * @emit confirm - 确认选择，返回选中值（单选 string，多选 string[]）
 * @emit cancel - 取消
 */
const props = withDefaults(defineProps<{
  modelValue: boolean
  dictKey: string
  title?: string
  multiple?: boolean
  width?: string
}>(), {
  title: '请选择',
  multiple: false,
  width: '650px',
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [value: string | string[]]
  cancel: []
}>()

/* ==================== 数据加载 ==================== */

/** 原始字典项 */
interface DictItem {
  id: number
  dictLabel: string
  dictValue: string
  description: string | null
}

const list = ref<DictItem[]>([])
const total = ref(0)
const loading = ref(false)

/** 加载字典数据（后端分页+搜索） */
async function loadData() {
  loading.value = true
  try {
    const res = await getDataDicts({
      dictKey: props.dictKey,
      page: page.value,
      pageSize: pageSize.value,
      keyword: filters.value.keyword || undefined,
    })
    list.value = (res.data.list || []) as DictItem[]
    total.value = res.data.total || 0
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
  { prop: 'searchQuery', label: '搜索', type: 'input', placeholder: '搜索标签或值', width: '200px' },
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

/* ==================== 表格列配置 ==================== */

const columns: ColumnConfig[] = [
  { prop: 'dictLabel', label: '字典标签', minWidth: 160 },
  { prop: 'dictValue', label: '字典值', minWidth: 160 },
  { prop: 'description', label: '描述', minWidth: 200 },
]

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

/** 单选：当前选中的行 */
const selectedRow = ref<DictItem | null>(null)
/** 多选：勾选的行列表 */
const selectedRows = ref<DictItem[]>([])

/** 是否有选中项（控制确定按钮禁用状态） */
const hasSelection = computed(() => {
  if (props.multiple) return selectedRows.value.length > 0
  return selectedRow.value !== null
})

/** 单选：行点击选中 */
function handleRowClick(row: DictItem) {
  selectedRow.value = row
}

/** 多选：勾选变化 */
function handleSelectionChange(rows: any[]) {
  selectedRows.value = rows as DictItem[]
}

/* ==================== 弹窗事件 ==================== */

function handleConfirm() {
  if (props.multiple) {
    emit('confirm', selectedRows.value.map((r) => r.dictValue))
  } else {
    if (selectedRow.value) {
      emit('confirm', selectedRow.value.dictValue)
    }
  }
  emit('update:modelValue', false)
}

function handleCancel() {
  emit('cancel')
  emit('update:modelValue', false)
}

/** 打开弹窗时重置状态并加载数据 */
watch(
  () => props.modelValue,
  (v) => {
    if (v) {
      selectedRow.value = null
      selectedRows.value = []
      filters.value = { keyword: '', searchQuery: '' }
      page.value = 1
      loadData()
    }
  }
)
</script>
<style scoped>
.dialog-toolbar-SearchBar {
  border: 0 none;
}
.dialog-toolbar-SearchBar :deep(.el-card__body) {
  padding: 0;
}
</style>
