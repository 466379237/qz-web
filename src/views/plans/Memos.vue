<!--
 * 备忘录 — 完整管理页
 * 记录「可能影响股票交易的事件」，复盘时由后端按日期 + 持仓标的筛选后注入智能体统一分析
 * 支持事件期 / 影响方向与说明 / 影响标的（股票、板块可多选）/ 规则类型 / 适用月份 / 动作
 * 提供列表视图（筛选 + 分页）与按月分组概览
-->
<template>
  <ListPage title="备忘录">
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
        <template #extra>
          <el-radio-group v-model="viewMode" size="small" @change="handleViewModeChange">
            <el-radio-button value="list">列表</el-radio-button>
            <el-radio-button value="month">按月</el-radio-button>
          </el-radio-group>
          <el-button type="primary" size="small" @click="openFormDialog(null)">新建备忘</el-button>
        </template>
      </SearchBar>
    </template>

    <template #table>
      <BaseTable
        v-if="viewMode === 'list'"
        :columns="columns"
        :data="list"
        :loading="loading"
        stripe
        show-actions
        :action-width="120"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-id="{ row }">
          <span class="num">{{ row.id }}</span>
        </template>
        <template #col-priority="{ row }">
          <el-tag :type="priorityTagType(row.priority)" size="small">
            {{ priorityLabel(row.priority) }}
          </el-tag>
        </template>
        <template #col-ruleType="{ row }">
          <el-tag v-if="row.ruleType" size="small" effect="light" :type="memoRuleTypeTagType(row.ruleType)">
            {{ memoRuleTypeLabel(row.ruleType) }}
          </el-tag>
          <span v-else>-</span>
        </template>
        <template #col-months="{ row }">
          {{ formatMemoMonths(row.months) }}
        </template>
        <template #col-eventPeriod="{ row }">
          {{ formatMemoEventPeriod(row.eventStartDate, row.eventEndDate) }}
        </template>
        <template #col-impactDirection="{ row }">
          <el-tag v-if="row.impactDirection" size="small" effect="light" :type="memoImpactTagType(row.impactDirection)">
            {{ memoImpactLabel(row.impactDirection) }}
          </el-tag>
          <span v-else>-</span>
        </template>
        <template #col-action="{ row }">
          {{ memoActionLabel(row.action) }}
        </template>
        <template #col-title="{ row }">
          <el-tooltip
            v-if="row.title || row.content"
            :content="row.content || row.title"
            placement="top"
            :show-after="400"
          >
            <span class="cell-ellipsis">{{ row.title || '备忘' }}</span>
          </el-tooltip>
          <span v-else>-</span>
        </template>
        <template #col-content="{ row }">
          <el-tooltip v-if="row.content" :content="row.content" placement="top" :show-after="400">
            <span class="cell-ellipsis">{{ row.content }}</span>
          </el-tooltip>
          <span v-else>-</span>
        </template>
        <template #col-target="{ row }">
          {{ formatMemoTargets(row.targets) }}
        </template>
        <template #col-createdAt="{ row }">
          {{ row.createdAt ? formatDateTime(row.createdAt) : '-' }}
        </template>
        <template #col-updatedAt="{ row }">
          {{ row.updatedAt ? formatDateTime(row.updatedAt) : '-' }}
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="openFormDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
        <template #empty>
          <el-empty description="暂无备忘录">
            <el-button type="primary" size="small" @click="openFormDialog(null)">新建备忘</el-button>
          </el-empty>
        </template>
      </BaseTable>

      <MemoMonthBoard
        v-else
        :memos="monthMemos"
        :loading="loading"
        @edit="openFormDialog"
        @create="openFormDialog(null)"
      />
    </template>

    <template #dialog>
      <MemoFormDialog v-model="dialogVisible" :memo="editingMemo" @saved="loadData" />

      <ConfirmDialog
        v-model="deleteDialogVisible"
        title="确认删除"
        :message="deleteMessage"
        confirm-text="删除"
        @confirm="handleDeleteConfirm"
      />
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'PlanMemos' })

import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import MemoFormDialog from './MemoFormDialog.vue'
import MemoMonthBoard from './MemoMonthBoard.vue'
import { getMemos, deleteMemo } from '@/api/memo'
import {
  MEMO_MONTH_OPTIONS,
  MEMO_RULE_TYPE_OPTIONS,
  formatMemoEventPeriod,
  formatMemoMonths,
  formatMemoTargets,
  memoActionLabel,
  memoImpactLabel,
  memoImpactTagType,
  memoRuleTypeLabel,
  memoRuleTypeTagType,
} from '@/constants/memo'
import type { Memo, MemoRuleType } from '@/types'
import { formatDateTime } from '@/utils/format'

const loading = ref(false)
const list = ref<Memo[]>([])
/** 按月视图数据（不参与分页，最多取 500 条用于年度概览） */
const monthMemos = ref<Memo[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
/** 视图模式：list 列表 / month 按月分组 */
const viewMode = ref<'list' | 'month'>('list')

/** 服务端筛选条件：空串表示不传，避免后端按空值过滤 */
const filters = reactive({
  keyword: '',
  priority: '' as '' | 1 | 2 | 3,
  ruleType: '' as '' | MemoRuleType,
  month: '' as '' | number,
})

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键词', type: 'input', width: '170px', placeholder: '标题/内容/股票/板块' },
  {
    prop: 'priority',
    label: '优先级',
    type: 'select',
    width: '110px',
    clearable: true,
    options: [
      { label: '高', value: 1 },
      { label: '中', value: 2 },
      { label: '低', value: 3 },
    ],
  },
  {
    prop: 'ruleType',
    label: '规则类型',
    type: 'select',
    width: '130px',
    clearable: true,
    options: MEMO_RULE_TYPE_OPTIONS.map((item) => ({ label: item.label, value: item.value })),
  },
  {
    prop: 'month',
    label: '适用月份',
    type: 'select',
    width: '110px',
    clearable: true,
    options: MEMO_MONTH_OPTIONS.map((item) => ({ label: item.label, value: item.value })),
  },
]

const columns: ColumnConfig[] = [
  { prop: 'id', label: 'ID', width: 70, align: 'center' },
  { prop: 'priority', label: '优先级', width: 80, align: 'center' },
  { prop: 'ruleType', label: '规则类型', width: 110 },
  { prop: 'eventPeriod', label: '事件期', width: 190 },
  { prop: 'impactDirection', label: '影响方向', width: 90, align: 'center' },
  { prop: 'months', label: '适用月份', width: 110 },
  { prop: 'action', label: '动作', width: 80, align: 'center' },
  { prop: 'title', label: '标题', minWidth: 140 },
  { prop: 'content', label: '内容', minWidth: 220 },
  { prop: 'target', label: '影响标的', minWidth: 180 },
  { prop: 'createdAt', label: '创建时间', width: 160 },
  { prop: 'updatedAt', label: '更新时间', width: 160 },
]

function priorityLabel(priority?: number) {
  return { 1: '高', 2: '中', 3: '低' }[priority || 2] || '中'
}

function priorityTagType(priority?: number) {
  if (priority === 1) return 'danger'
  if (priority === 3) return 'info'
  return 'warning'
}

/** 组装查询参数，空值不传 */
function buildParams() {
  return {
    keyword: filters.keyword.trim() || undefined,
    priority: filters.priority === '' ? undefined : filters.priority,
    ruleType: filters.ruleType || undefined,
    month: filters.month === '' ? undefined : filters.month,
  }
}

async function loadData() {
  loading.value = true
  try {
    const params = buildParams()
    if (viewMode.value === 'month') {
      const res = await getMemos({ ...params, page: 1, pageSize: 500 })
      if (res.code !== 0) {
        ElMessage.error(res.message || '加载备忘录失败')
        monthMemos.value = []
        return
      }
      monthMemos.value = res.data?.list || []
      return
    }
    const res = await getMemos({ ...params, page: page.value, pageSize: pageSize.value })
    if (res.code !== 0) {
      ElMessage.error(res.message || '加载备忘录失败')
      list.value = []
      total.value = 0
      return
    }
    list.value = res.data?.list || []
    total.value = res.data?.total || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载备忘录失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  loadData()
}

function handleReset() {
  filters.keyword = ''
  filters.priority = ''
  filters.ruleType = ''
  filters.month = ''
  page.value = 1
  loadData()
}

function handleViewModeChange() {
  page.value = 1
  loadData()
}

function handlePageChange(value: number) {
  page.value = value
  loadData()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadData()
}

/* ===== 新建 / 编辑弹窗 ===== */
const dialogVisible = ref(false)
const editingMemo = ref<Memo | null>(null)

function openFormDialog(row: Memo | null) {
  editingMemo.value = row
  dialogVisible.value = true
}

/* ===== 删除 ===== */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<Memo | null>(null)
const deleteMessage = computed(() =>
  deleteTarget.value ? `确认删除备忘「${deleteTarget.value.title || '未命名'}」？` : '',
)

function handleDelete(row: Memo) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteMemo(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '删除失败')
  }
}

onMounted(loadData)
</script>

<style scoped>
.cell-ellipsis {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
