<!--
 * PlanListDialog 日期计划列表弹窗
 * 显示指定日期的所有计划，支持状态变更、复盘、编辑、删除等操作
 * SearchBar + BaseTable 查询弹出框模式，替代手写 div 列表
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="`${date} 计划列表`"
    width="800px"
    :draggable="true"
    :resizable="true"
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <!-- 搜索栏：按股票名称/代码过滤 -->
    <SearchBar
      :model="filters"
      :fields="searchFields"
      show-search
      show-reset
      class="dialog-searchbar"
      @search="handleSearch"
      @reset="handleReset"
    />

    <!-- 计划列表表格 -->
    <BaseTable
      :columns="columns"
      :data="filteredPlans"
      :show-pagination="false"
      show-actions
      :action-width="210"
      stripe
    >
      <!-- 股票列：名称 + 代码，风控提醒计划特殊显示，多天计划带「组」标识 -->
      <template #col-stockName="{ row }">
        <div class="stock-cell">
          <el-tag v-if="row.groupId" type="warning" size="small" effect="dark" class="group-tag">组</el-tag>
          <span v-if="row.source === 'SYSTEM' && row.stockCode === 'POS_CTRL'" class="stock-name stock-name--risk">
            仓位控制 (风控提醒)
          </span>
          <template v-else-if="row.stockCode">
            <span class="stock-name">{{ row.stockName }}</span>
            <span class="stock-code">{{ row.stockCode }}</span>
          </template>
          <span v-else class="empty-value">无具体股票</span>
        </div>
      </template>

      <!-- 优先级列：tag 标签 -->
      <template #col-priority="{ row }">
        <el-tag :type="priorityTagType(row.priority)" size="small" effect="plain">
          {{ priorityLabel(row.priority) }}
        </el-tag>
      </template>

      <!-- 操作类型列：tag 标签 -->
      <template #col-action="{ row }">
        <el-tag :type="actionTagType(row.action)" size="small">
          {{ actionLabel(row.action) }}
        </el-tag>
      </template>

      <!-- 状态列：tag 标签 -->
      <template #col-status="{ row }">
        <el-tag :type="statusTagType(row.status)" size="small">
          {{ statusLabel(row.status) }}
        </el-tag>
      </template>

      <!-- 类型列：模板类型标签 -->
      <template #col-planType="{ row }">
        <el-tag v-if="row.planType" size="small" :type="planTypeTagType(row.planType)">
          {{ planTypeLabel(row.planType) }}
        </el-tag>
        <span v-else class="empty-value">-</span>
      </template>

      <!-- 实际价列：价格 + 达标/未达标标签 -->
      <template #col-actualPrice="{ row }">
        <span v-if="row.actualPrice != null">
          <span>¥{{ row.actualPrice?.toFixed(3) }}</span>
          <el-tag
            :type="row.targetReached ? 'success' : 'danger'"
            size="small"
            style="margin-left: 4px;"
          >
            {{ row.targetReached ? '达标' : '未达标' }}
          </el-tag>
        </span>
        <span v-else class="empty-value">-</span>
      </template>

      <!-- 内容列：直接显示 -->
      <template #col-content="{ row }">
        <span>{{ row.content || '-' }}</span>
      </template>

      <!-- 操作列：根据状态显示不同按钮，删除按钮始终可见；多天计划显示「编辑组」「删组」按钮 -->
      <template #action="{ row }">
        <template v-if="row.status === 'PENDING'">
          <el-button type="success" link size="small" @click="handleMarkExecuted(row)">标记已执行</el-button>
          <el-button type="primary" link size="small" @click="handleEdit(row)">编辑</el-button>
          <el-button v-if="row.groupId" type="warning" link size="small" @click="handleEditGroup(row)">编辑组</el-button>
        </template>
        <template v-else-if="row.status === 'EXECUTED'">
          <el-button type="warning" link size="small" @click="handleReview(row)">复盘</el-button>
        </template>
        <template v-else-if="row.status === 'REVIEWED'">
          <el-button type="primary" link size="small" @click="handleViewReview(row)">查看复盘</el-button>
        </template>
        <el-button type="danger" link size="small" @click="handleDelete(row)">删除</el-button>
        <el-button v-if="row.groupId" type="danger" link size="small" @click="handleDeleteGroup(row)">删组</el-button>
      </template>
    </BaseTable>

    <!-- 底部操作 -->
    <template #footer>
      <el-button type="primary" @click="handleAddPlan">新增计划</el-button>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { SearchBar, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { WeeklyPlan } from '@/types'

const props = defineProps<{
  modelValue: boolean
  date: string
  plans: WeeklyPlan[]
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  add: [date: string]
  edit: [plan: WeeklyPlan]
  /** 编辑组计划：传出 groupId 供父组件查询组计划详情后回显 */
  'edit-group': [groupId: string]
  delete: [planId: number]
  /** 批量删除：按 groupId 或 ids 删除 */
  'delete-batch': [payload: { groupId?: string; ids?: number[] }]
  'update-status': [planId: number, status: string]
  review: [plan: WeeklyPlan]
  'view-review': [plan: WeeklyPlan]
}>()

/* ==================== 搜索 ==================== */

const filters = ref({ keyword: '', searchQuery: '' })

const searchFields: FieldConfig[] = [
  { prop: 'searchQuery', label: '搜索', type: 'input', placeholder: '股票名称/代码', width: '200px' },
]

function handleSearch() {
  filters.value.keyword = filters.value.searchQuery
}

function handleReset() {
  filters.value.searchQuery = ''
  filters.value.keyword = ''
}

/** 前端过滤：按股票名称或代码筛选 */
const filteredPlans = computed(() => {
  if (!filters.value.keyword) return props.plans
  const q = filters.value.keyword.toLowerCase()
  return props.plans.filter(
    (p) => p.stockName.toLowerCase().includes(q) || p.stockCode.toLowerCase().includes(q)
  )
})

/* ==================== 表格列配置 ==================== */

const columns: ColumnConfig[] = [
  { prop: 'stockName', label: '股票', minWidth: 100 },
  { prop: 'priority', label: '优先', width: 60 },
  
  { prop: 'planType', label: '类型', width: 80 },
  { prop: 'status', label: '状态', width: 70 },
  { prop: 'content', label: '内容', minWidth: 160 },

  { prop: 'action', label: '操作', width: 55 },
]

/* ==================== 标签映射 ==================== */

function actionLabel(action: string): string {
  const map: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
  return map[action] || action
}

function actionTagType(action: string): string {
  const map: Record<string, string> = { BUY: 'danger', SELL: 'success', WATCH: 'info' }
  return map[action] || 'info'
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: '待执行',
    EXECUTED: '已执行',
    CANCELLED: '已取消',
    SKIPPED: '已跳过',
    REVIEWED: '已复盘',
  }
  return map[status] || status
}

function statusTagType(status: string): string {
  const map: Record<string, string> = {
    PENDING: 'warning',
    EXECUTED: 'success',
    CANCELLED: 'info',
    SKIPPED: 'info',
    REVIEWED: '',
  }
  return map[status] || 'info'
}

function priorityLabel(priority?: number): string {
  const map: Record<number, string> = { 1: '高', 2: '中', 3: '低' }
  return priority != null ? map[priority] || '-' : '-'
}

function priorityTagType(priority?: number): string {
  const map: Record<number, string> = { 1: 'danger', 2: 'warning', 3: 'info' }
  return priority != null ? map[priority] || 'info' : 'info'
}

/** 模板类型名称映射 */
function planTypeLabel(type?: string): string {
  const map: Record<string, string> = {
    BUY_STOCK: '买入',
    SELL_STOCK: '卖出',
    POSITION_CTRL: '风控',
  }
  return type ? (map[type] || type) : '-'
}

/** 模板类型标签颜色 */
function planTypeTagType(type?: string): string {
  const map: Record<string, string> = {
    BUY_STOCK: 'danger',
    SELL_STOCK: 'success',
    POSITION_CTRL: 'warning',
  }
  return type ? (map[type] || 'info') : 'info'
}

/* ==================== 事件处理 ==================== */

function handleAddPlan() {
  emit('add', props.date)
}

function handleEdit(plan: WeeklyPlan) {
  emit('edit', plan)
}

/** 编辑组计划：传出 groupId，父组件负责查询组计划详情后回显到弹窗 */
function handleEditGroup(plan: WeeklyPlan) {
  if (!plan.groupId) return
  emit('edit-group', plan.groupId)
}

async function handleDelete(plan: WeeklyPlan) {
  try {
    await ElMessageBox.confirm(`确定删除计划「${plan.stockName || plan.content}」吗？`, '提示', { type: 'warning' })
    emit('delete', plan.id)
  } catch { /* 用户取消 */ }
}

/** 批量删除组计划：确认后传出 groupId，父组件调用批量删除接口 */
async function handleDeleteGroup(plan: WeeklyPlan) {
  if (!plan.groupId) return
  try {
    await ElMessageBox.confirm(
      `确定删除组计划「${plan.stockName || plan.content || '(无标题)'}」吗？将同时删除该组所有未删除日期的计划。`,
      '批量删除提示',
      { type: 'warning' }
    )
    emit('delete-batch', { groupId: plan.groupId })
  } catch { /* 用户取消 */ }
}

function handleMarkExecuted(plan: WeeklyPlan) {
  emit('update-status', plan.id, 'EXECUTED')
}

function handleMarkCancelled(plan: WeeklyPlan) {
  emit('update-status', plan.id, 'CANCELLED')
}

function handleReview(plan: WeeklyPlan) {
  emit('review', plan)
}

function handleViewReview(plan: WeeklyPlan) {
  emit('view-review', plan)
}
</script>

<style scoped>
/* 弹窗内搜索栏：去除卡片边框和内边距，与 DictPickerDialog 风格一致 */
.dialog-searchbar {
  margin-bottom: 8px;
}
.dialog-searchbar :deep(.el-card) {
  border: 0 none;
  box-shadow: none;
}
.dialog-searchbar :deep(.el-card__body) {
  padding: 0;
}
.stock-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.group-tag {
  flex-shrink: 0;
}
.stock-name {
  font-weight: 600;
  font-size: 13px;
}
.stock-name--risk {
  color: #e6a23c;
  font-size: 13px;
}
.stock-code {
  color: var(--text-secondary);
  font-size: 12px;
  margin-left: 4px;
}
.empty-value {
  color: var(--text-secondary);
}
</style>