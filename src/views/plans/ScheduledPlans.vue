<!--
 * 定时计划 — 周期性规则 CRUD
 * PLAN：到期写入计划日历；HOTSPOT_REFRESH：交易日定时刷新热点风向
-->
<template>
  <ListPage title="定时计划">
    <template #search>
      <SearchBar :model="filters" :fields="searchFields" @search="handleSearch" @reset="handleReset">
        <template #extra>
          <el-button type="primary" size="small" @click="openFormDialog(null)">新建规则</el-button>
        </template>
      </SearchBar>
    </template>

    <template #table>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        style="margin-bottom: 6px;"
        title="计划待办到期写入「计划日历」（不代表成交）；刷新热点风向会在指定交易日时刻执行完整 AI 查询并更新快照。"
      />

      <BaseTable
        :columns="columns"
        :data="pagedList"
        :loading="loading"
        stripe
        show-actions
        :action-width="220"
        :total="filteredList.length"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event"
        @size-change="handleSizeChange"
      >
        <!-- 任务ID：等宽数字，便于对照后端 scheduled_plans.id 排查 -->
        <template #col-id="{ row }">
          <span class="num">{{ row.id }}</span>
        </template>
        <template #col-taskType="{ row }">
          {{ taskTypeLabel(row.taskType) }}
        </template>
        <template #col-recurType="{ row }">
          {{ recurTypeLabel(row.recurType) }}
        </template>
        <template #col-recurValue="{ row }">
          {{ formatRecurValue(row) }}
        </template>
        <template #col-runTime="{ row }">
          {{ row.runTime || '-' }}
        </template>
        <template #col-action="{ row }">
          <!-- AI 盯盘分析/刷新热点非交易意图类任务，无买卖动作 -->
          <span v-if="(row.taskType || 'PLAN') !== 'PLAN'">-</span>
          <span v-else>{{ actionLabel(row.action) }}</span>
        </template>
        <template #col-enabled="{ row }">
          <el-switch
            :model-value="row.enabled"
            :loading="togglingId === row.id"
            @change="(v: boolean) => handleToggle(row, v)"
          />
        </template>
        <template #col-runStatus="{ row }">
          <el-tag :type="row.runStatus === 'DONE' ? 'success' : 'info'" size="small">
            {{ runStatusLabel(row.runStatus) }}
          </el-tag>
        </template>
        <template #col-lastRunDate="{ row }">
          {{ row.lastRunDate ? String(row.lastRunDate).slice(0, 10) : '-' }}
        </template>
        <template #col-remindWorkdayBefore="{ row }">
          <el-tag v-if="row.remindWorkdayBefore" type="warning" size="small">提前1个工作日</el-tag>
          <span v-else class="empty-value">-</span>
        </template>
        <template #empty>
          <el-empty description="暂无定时规则。可新建计划待办，或「交易日 10:00 / 14:00 刷新热点风向」。">
            <el-button type="primary" size="small" @click="openFormDialog(null)">新建规则</el-button>
          </el-empty>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" link @click="openFormDialog(row)">编辑</el-button>
          <el-button size="small" type="warning" link :loading="runningId === row.id" @click="handleRun(row)">
            立即执行
          </el-button>
          <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
        </template>
      </BaseTable>
    </template>

    <template #dialog>
      <!-- 新建/编辑弹窗：抽离为共享组件（计划日历入口同样复用） -->
      <ScheduledPlanFormDialog
        v-model="dialogVisible"
        :plan="editingPlan"
        @saved="handleScheduledSaved"
      />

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
defineOptions({ name: 'ScheduledPlans' })

import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ListPage, SearchBar, BaseTable, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import ScheduledPlanFormDialog from './ScheduledPlanFormDialog.vue'
import {
  getScheduledPlans,
  setScheduledPlanEnabled,
  deleteScheduledPlan,
  deleteScheduledPlansByConfig,
  runScheduledPlan,
} from '@/api/scheduledPlan'
import type {
  ScheduledPlan,
  ScheduledRecurType,
  ScheduledTaskType,
} from '@/types'

const loading = ref(false)
const list = ref<ScheduledPlan[]>([])
const page = ref(1)
const pageSize = ref(10)
const togglingId = ref<number | null>(null)
const runningId = ref<number | null>(null)

const filters = reactive({
  name: '',
  enabled: '' as '' | 'true' | 'false',
  taskType: '' as '' | ScheduledTaskType,
  recurType: '' as '' | ScheduledRecurType,
})

const searchFields: FieldConfig[] = [
  { prop: 'name', label: '名称', type: 'input', width: '160px', placeholder: '规则名称' },
  {
    prop: 'taskType',
    label: '任务',
    type: 'select',
    width: '140px',
    clearable: true,
    options: [
      { label: '计划待办', value: 'PLAN' },
      { label: '刷新热点', value: 'HOTSPOT_REFRESH' },
      { label: '盘中AI分析', value: 'AI_ANALYSIS' },
      { label: '周复盘', value: 'WEEKLY_ANALYSIS' },
      { label: '月复盘', value: 'MONTHLY_ANALYSIS' },
    ],
  },
  {
    prop: 'enabled',
    label: '启用',
    type: 'select',
    width: '120px',
    clearable: true,
    options: [
      { label: '已启用', value: 'true' },
      { label: '已停用', value: 'false' },
    ],
  },
  {
    prop: 'recurType',
    label: '周期',
    type: 'select',
    width: '140px',
    clearable: true,
    options: [
      { label: '每周', value: 'WEEKLY' },
      { label: '每月', value: 'MONTHLY' },
      { label: '交易日', value: 'WORKDAY' },
      { label: '交割日提醒', value: 'DELIVERY' },
    ],
  },
]

const columns: ColumnConfig[] = [
  { prop: 'id', label: 'ID', width: 70, align: 'center' },
  { prop: 'name', label: '规则名称', minWidth: 140 },
  { prop: 'taskType', label: '任务类型', width: 110 },
  { prop: 'recurType', label: '周期', width: 100 },
  { prop: 'recurValue', label: '周期明细', minWidth: 120 },
  { prop: 'runTime', label: '时刻', width: 80 },
  { prop: 'remindWorkdayBefore', label: '提醒', width: 100 },
  { prop: 'action', label: '意图', width: 70 },
  { prop: 'enabled', label: '启用', width: 80 },
  { prop: 'runStatus', label: '状态', width: 90 },
  { prop: 'lastRunDate', label: '上次执行', width: 120 },
]

const filteredList = computed(() => {
  const nameQ = filters.name.trim().toLowerCase()
  return list.value.filter((item) => {
    if (nameQ && !item.name.toLowerCase().includes(nameQ)) return false
    if (filters.enabled === 'true' && !item.enabled) return false
    if (filters.enabled === 'false' && item.enabled) return false
    if (filters.taskType && (item.taskType || 'PLAN') !== filters.taskType) return false
    if (filters.recurType && item.recurType !== filters.recurType) return false
    return true
  })
})

const pagedList = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function taskTypeLabel(t?: string) {
  if (t === 'HOTSPOT_REFRESH') return '刷新热点'
  if (t === 'AI_ANALYSIS') return '盘中AI分析'
  if (t === 'WEEKLY_ANALYSIS') return '周复盘'
  if (t === 'MONTHLY_ANALYSIS') return '月复盘'
  return '计划待办'
}

function runStatusLabel(status?: string) {
  if (status === 'DONE') return '已执行'
  return '未执行'
}

function recurTypeLabel(t: string) {
  if (t === 'WEEKLY') return '每周'
  if (t === 'MONTHLY') return '每月'
  if (t === 'WORKDAY') return '交易日'
  if (t === 'DELIVERY') return '交割日提醒'
  return t
}

function actionLabel(a: string) {
  if (a === 'BUY') return '买入'
  if (a === 'SELL') return '卖出'
  return '关注'
}

/** 交割日类型 → 名称 映射（与后端 deliveryCalendars 保持一致） */
const DELIVERY_TYPES: Record<string, string> = {
  INDEX_FUTURES: '股指期货交割日',
  ETF_OPTIONS: 'ETF期权交割日',
  A50: '富时A50交割日',
}

function formatRecurValue(row: ScheduledPlan) {
  if ((row.taskType || 'PLAN') === 'HOTSPOT_REFRESH') {
    const map: Record<string, string> = {
      today: '今天',
      week: '本周',
      month: '本月',
      all: '全部',
    }
    return map[row.recurValue] || row.recurValue || '今天'
  }
  if (row.recurType === 'DELIVERY') {
    // 内置交割日规则按 deliveryType 显示具体交割日；用户自建全量交割日提醒显示默认
    const typeName = row.deliveryType ? DELIVERY_TYPES[row.deliveryType] : undefined
    return typeName || '每月1日'
  }
  if (row.recurType === 'WORKDAY') return '周一至周五'
  if (row.recurType === 'MONTHLY') {
    const days = (row.recurValue || '')
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => n >= 1 && n <= 31)
    return `每月 ${days.join('、')} 日`
  }
  if (row.recurType === 'WEEKLY') {
    const map: Record<number, string> = {
      1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 7: '日',
    }
    const days = (row.recurValue || '')
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => n >= 1 && n <= 7)
      .map((n) => `周${map[n]}`)
    return days.join('、') || '-'
  }
  return row.recurValue || '-'
}

async function loadData() {
  loading.value = true
  try {
    const res = await getScheduledPlans()
    if (res.code !== 0) {
      ElMessage.error(res.message || '加载定时计划失败')
      list.value = []
      return
    }
    list.value = res.data?.list || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载定时计划失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
}

function handleReset() {
  filters.name = ''
  filters.enabled = ''
  filters.taskType = ''
  filters.recurType = ''
  page.value = 1
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
}

async function handleToggle(row: ScheduledPlan, enabled: boolean) {
  togglingId.value = row.id
  try {
    await setScheduledPlanEnabled(row.id, enabled)
    row.enabled = enabled
    ElMessage.success(enabled ? '已启用' : '已停用')
  } catch {
    await loadData()
  } finally {
    togglingId.value = null
  }
}

async function handleRun(row: ScheduledPlan) {
  runningId.value = row.id
  try {
    const res = await runScheduledPlan(row.id)
    if (res.code !== 0) {
      ElMessage.error(res.message || '执行失败')
      return
    }
    const isHotspot = (row.taskType || 'PLAN') === 'HOTSPOT_REFRESH'
    const isAi = (row.taskType || 'PLAN') === 'AI_ANALYSIS'
    ElMessage.success(
      isHotspot ? '已执行，可打开热点风向查看最新快照'
        : isAi ? '已执行，可打开热点风向「今天」页签查看AI分析'
          : '已执行，可在计划日历查看生成结果',
    )
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '执行失败')
  } finally {
    runningId.value = null
  }
}

/** 新建/编辑弹窗（表单已抽离至 ScheduledPlanFormDialog） */
const dialogVisible = ref(false)
const editingPlan = ref<ScheduledPlan | null>(null)

function openFormDialog(row: ScheduledPlan | null) {
  editingPlan.value = row
  dialogVisible.value = true
}

/** 保存成功后刷新列表 */
function handleScheduledSaved() {
  loadData()
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ScheduledPlan | null>(null)
const deleteMessage = computed(() =>
  deleteTarget.value ? `确认删除定时规则「${deleteTarget.value.name}」？` : '',
)

/** 查询并统计"同名同配置"的任务（含当前行） */
async function findSameConfig(row: ScheduledPlan) {
  const res = await getScheduledPlans({ name: row.name })
  const list = res.data?.list || []
  return list.filter((p) =>
    p.recurType === row.recurType
    && String(p.recurValue || '') === String(row.recurValue || '')
  )
}

async function handleDelete(row: ScheduledPlan) {
  try {
    const sameList = await findSameConfig(row)
    if (sameList.length <= 1) {
      // 无相同任务：保持原有单条确认
      deleteTarget.value = row
      deleteDialogVisible.value = true
      return
    }
    // 存在相同任务：询问仅删除本条或全部删除
    const action = await ElMessageBox.confirm(
      `检测到 ${sameList.length} 条同名同配置的定时任务「${row.name}」，如何处理？`,
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: `全部删除（${sameList.length} 条）`,
        cancelButtonText: '仅删除本条',
        distinguishCancelAndClose: true,
      },
    ).catch((r) => r) // 捕获取消/关闭

    if (action === 'confirm') {
      // 全部删除
      const res = await deleteScheduledPlansByConfig({
        name: row.name,
        recurType: row.recurType,
        recurValue: row.recurValue,
      })
      ElMessage.success(`已删除 ${res.data?.deleted ?? sameList.length} 条相同任务`)
    } else if (action === 'cancel') {
      // 仅删除本条
      await deleteScheduledPlan(row.id)
      ElMessage.success('已删除')
    } else {
      return // 关闭弹窗，不删除
    }
    await loadData()
  } catch {
    /* 请求失败已由拦截器提示 */
  }
}

async function handleDeleteConfirm() {
  if (!deleteTarget.value) return
  try {
    await deleteScheduledPlan(deleteTarget.value.id)
    ElMessage.success('已删除')
    deleteDialogVisible.value = false
    await loadData()
  } catch {
    /* 已提示 */
  }
}

onMounted(() => {
  loadData()
})
</script>
