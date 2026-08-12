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
        style="margin-bottom: 12px;"
        title="计划待办到期写入「计划日历」（不代表成交）；刷新热点风向会在指定交易日时刻执行完整 AI 查询并更新快照。"
      />

      <BaseTable
        :columns="columns"
        :data="pagedList"
        :loading="loading"
        stripe
        show-actions
        action-width="220"
        :total="filteredList.length"
        :page="page"
        :page-size="pageSize"
        @page-change="page = $event"
        @size-change="handleSizeChange"
      >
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
          <span v-if="(row.taskType || 'PLAN') === 'HOTSPOT_REFRESH'">-</span>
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
      <EditDialog
        v-model="dialogVisible"
        :is-edit="isEditing"
        edit-title="编辑定时计划"
        create-title="新建定时计划"
        width="560px"
        :submitting="saving"
        label-width="100px"
        @confirm="handleFormSave"
        @close="handleFormClosed"
      >
        <template #form>
          <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px" size="small">
            <el-form-item label="规则名称" prop="name">
              <el-input v-model="form.name" maxlength="64" placeholder="如：交易日10点刷新热点" />
            </el-form-item>
            <el-form-item label="任务类型" prop="taskType">
              <el-select v-model="form.taskType" style="width: 100%;" @change="onTaskTypeChange">
                <el-option label="计划待办" value="PLAN" />
                <el-option label="刷新热点风向" value="HOTSPOT_REFRESH" />
              </el-select>
            </el-form-item>

            <template v-if="form.taskType === 'HOTSPOT_REFRESH'">
              <el-form-item label="周期类型">
                <el-input model-value="交易日（周一至周五）" disabled />
              </el-form-item>
              <el-form-item label="执行时刻" prop="runTime">
                <el-time-select
                  v-model="form.runTime"
                  start="09:00"
                  step="00:15"
                  end="15:00"
                  placeholder="选择时刻"
                  style="width: 100%;"
                />
              </el-form-item>
              <el-form-item label="数据周期" prop="hotspotPeriod">
                <el-select v-model="form.hotspotPeriod" style="width: 100%;">
                  <el-option label="今天" value="today" />
                  <el-option label="本周" value="week" />
                  <el-option label="本月" value="month" />
                  <el-option label="全部（今/周/月）" value="all" />
                </el-select>
              </el-form-item>
              <el-form-item label="说明">
                <span style="font-size: 13px; color: var(--text-secondary);">
                  到期执行完整「AI 查询」链路（拉数 + 个股短评 + 整页解读），写入服务端快照；打开热点页即可看到最新数据。
                </span>
              </el-form-item>
            </template>

            <template v-else>
              <el-form-item label="周期类型" prop="recurType">
                <el-select v-model="form.recurType" style="width: 100%;" @change="onRecurTypeChange">
                  <el-option label="每周" value="WEEKLY" />
                  <el-option label="每月" value="MONTHLY" />
                  <el-option label="交易日" value="WORKDAY" />
                  <el-option label="交割日仓位提醒" value="DELIVERY" />
                </el-select>
              </el-form-item>
              <el-form-item v-if="form.recurType === 'WEEKLY'" label="执行星期" prop="weekdays">
                <el-select v-model="form.weekdays" multiple style="width: 100%;" placeholder="选择星期">
                  <el-option v-for="d in weekdayOptions" :key="d.value" :label="d.label" :value="d.value" />
                </el-select>
              </el-form-item>
              <el-form-item v-if="form.recurType === 'MONTHLY'" label="每月几号" prop="monthDay">
                <el-input-number v-model="form.monthDay" :min="1" :max="31" />
                <span style="margin-left: 8px; color: var(--text-secondary); font-size: 12px;">
                  若落在周末则顺延至下一工作日
                </span>
              </el-form-item>
              <el-form-item v-if="form.recurType === 'DELIVERY'" label="说明">
                <span style="font-size: 13px; color: var(--text-secondary);">
                  每月 1 日自动生成当月交割日仓位控制提醒
                </span>
              </el-form-item>
              <el-form-item label="执行时刻">
                <el-time-select
                  v-model="form.runTime"
                  start="00:00"
                  step="00:15"
                  end="23:45"
                  clearable
                  placeholder="可选，空则到期日任意时刻"
                  style="width: 100%;"
                />
              </el-form-item>
              <template v-if="form.recurType !== 'DELIVERY'">
                <el-form-item label="操作意图" prop="action">
                  <el-select v-model="form.action" style="width: 100%;">
                    <el-option label="关注" value="WATCH" />
                    <el-option label="买入" value="BUY" />
                    <el-option label="卖出" value="SELL" />
                  </el-select>
                </el-form-item>
                <el-row :gutter="12">
                  <el-col :span="12">
                    <el-form-item label="证券代码">
                      <el-input v-model="form.stockCode" placeholder="可选" maxlength="10" />
                    </el-form-item>
                  </el-col>
                  <el-col :span="12">
                    <el-form-item label="证券名称">
                      <el-input v-model="form.stockName" placeholder="可选" maxlength="32" />
                    </el-form-item>
                  </el-col>
                </el-row>
                <el-form-item label="优先级" prop="priority">
                  <el-select v-model="form.priority" style="width: 100%;">
                    <el-option label="高" :value="1" />
                    <el-option label="中" :value="2" />
                    <el-option label="低" :value="3" />
                  </el-select>
                </el-form-item>
                <el-form-item label="颜色">
                  <el-color-picker v-model="form.color" />
                </el-form-item>
                <el-form-item label="计划内容">
                  <el-input v-model="form.content" type="textarea" :rows="3" placeholder="写入日历时的计划内容" />
                </el-form-item>
                <el-form-item label="备注">
                  <el-input v-model="form.note" type="textarea" :rows="2" />
                </el-form-item>
              </template>
            </template>

            <el-form-item label="启用">
              <el-switch v-model="form.enabled" />
            </el-form-item>
          </el-form>
        </template>
      </EditDialog>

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
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { ListPage, SearchBar, BaseTable, EditDialog, ConfirmDialog } from '@/components/base'
import type { ColumnConfig, FieldConfig } from '@/components/base'
import {
  getScheduledPlans,
  createScheduledPlan,
  updateScheduledPlan,
  setScheduledPlanEnabled,
  deleteScheduledPlan,
  runScheduledPlan,
} from '@/api/scheduledPlan'
import type {
  ScheduledPlan,
  ScheduledRecurType,
  ScheduledTaskType,
  WeeklyPlanAction,
} from '@/types'

const loading = ref(false)
const list = ref<ScheduledPlan[]>([])
const page = ref(1)
const pageSize = ref(20)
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
  { prop: 'name', label: '规则名称', minWidth: 140 },
  { prop: 'taskType', label: '任务类型', width: 110 },
  { prop: 'recurType', label: '周期', width: 100 },
  { prop: 'recurValue', label: '周期明细', minWidth: 120 },
  { prop: 'runTime', label: '时刻', width: 80 },
  { prop: 'action', label: '意图', width: 70 },
  { prop: 'enabled', label: '启用', width: 80 },
  { prop: 'runStatus', label: '状态', width: 90 },
  { prop: 'lastRunDate', label: '上次执行', width: 120 },
]

const weekdayOptions = [
  { label: '周一', value: 1 },
  { label: '周二', value: 2 },
  { label: '周三', value: 3 },
  { label: '周四', value: 4 },
  { label: '周五', value: 5 },
  { label: '周六', value: 6 },
  { label: '周日', value: 7 },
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
  if (row.recurType === 'DELIVERY') return '每月1日'
  if (row.recurType === 'WORKDAY') return '周一至周五'
  if (row.recurType === 'MONTHLY') return `每月 ${row.recurValue} 日`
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
    ElMessage.success(isHotspot ? '已执行，可打开热点风向查看最新快照' : '已执行，可在计划日历查看生成结果')
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '执行失败')
  } finally {
    runningId.value = null
  }
}

/** 表单 */
const dialogVisible = ref(false)
const isEditing = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()

interface FormModel {
  name: string
  enabled: boolean
  taskType: ScheduledTaskType
  recurType: ScheduledRecurType
  runTime: string
  hotspotPeriod: 'today' | 'week' | 'month' | 'all'
  weekdays: number[]
  monthDay: number
  action: WeeklyPlanAction
  stockCode: string
  stockName: string
  priority: 1 | 2 | 3
  color: string
  content: string
  note: string
}

function emptyForm(): FormModel {
  return {
    name: '',
    enabled: true,
    taskType: 'PLAN',
    recurType: 'WEEKLY',
    runTime: '',
    hotspotPeriod: 'today',
    weekdays: [1],
    monthDay: 1,
    action: 'WATCH',
    stockCode: '',
    stockName: '',
    priority: 2,
    color: '#409eff',
    content: '',
    note: '',
  }
}

const form = reactive<FormModel>(emptyForm())

const formRules: FormRules = {
  name: [{ required: true, message: '请输入规则名称', trigger: 'blur' }],
  taskType: [{ required: true, message: '请选择任务类型', trigger: 'change' }],
  recurType: [{ required: true, message: '请选择周期类型', trigger: 'change' }],
  runTime: [
    {
      validator: (_r, _v, cb) => {
        if (form.taskType === 'HOTSPOT_REFRESH' && !form.runTime) {
          cb(new Error('请选择执行时刻'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
  weekdays: [
    {
      validator: (_r, _v, cb) => {
        if (
          form.taskType === 'PLAN'
          && form.recurType === 'WEEKLY'
          && (!form.weekdays || form.weekdays.length === 0)
        ) {
          cb(new Error('请选择至少一个星期'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
  monthDay: [
    {
      validator: (_r, _v, cb) => {
        if (
          form.taskType === 'PLAN'
          && form.recurType === 'MONTHLY'
          && (!form.monthDay || form.monthDay < 1 || form.monthDay > 31)
        ) {
          cb(new Error('日号须为 1-31'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
}

function onTaskTypeChange() {
  if (form.taskType === 'HOTSPOT_REFRESH') {
    form.recurType = 'WORKDAY'
    if (!form.runTime) form.runTime = '10:00'
    form.hotspotPeriod = form.hotspotPeriod || 'today'
  }
  formRef.value?.clearValidate()
}

function onRecurTypeChange() {
  formRef.value?.clearValidate(['weekdays', 'monthDay'])
}

function openFormDialog(row: ScheduledPlan | null) {
  Object.assign(form, emptyForm())
  if (row) {
    isEditing.value = true
    editingId.value = row.id
    form.name = row.name
    form.enabled = row.enabled
    form.taskType = (row.taskType || 'PLAN') as ScheduledTaskType
    form.recurType = row.recurType
    form.runTime = row.runTime || ''
    form.action = row.action
    form.stockCode = row.stockCode || ''
    form.stockName = row.stockName || ''
    form.priority = (row.priority as 1 | 2 | 3) || 2
    form.color = row.color || '#409eff'
    form.content = row.content || ''
    form.note = row.note || ''
    if (form.taskType === 'HOTSPOT_REFRESH') {
      form.hotspotPeriod = (['today', 'week', 'month', 'all'].includes(row.recurValue)
        ? row.recurValue
        : 'today') as FormModel['hotspotPeriod']
      form.recurType = 'WORKDAY'
      if (!form.runTime) form.runTime = '10:00'
    } else if (row.recurType === 'WEEKLY') {
      form.weekdays = (row.recurValue || '')
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => n >= 1 && n <= 7)
    } else if (row.recurType === 'MONTHLY') {
      form.monthDay = parseInt(row.recurValue || '1', 10) || 1
    }
  } else {
    isEditing.value = false
    editingId.value = null
  }
  dialogVisible.value = true
}

function handleFormClosed() {
  formRef.value?.resetFields()
}

function buildPayload() {
  if (form.taskType === 'HOTSPOT_REFRESH') {
    return {
      name: form.name.trim(),
      enabled: form.enabled,
      taskType: 'HOTSPOT_REFRESH' as const,
      recurType: 'WORKDAY' as const,
      recurValue: form.hotspotPeriod,
      runTime: form.runTime,
      action: 'WATCH' as const,
      stockCode: '',
      stockName: '',
    }
  }

  let recurValue = ''
  if (form.recurType === 'WEEKLY') {
    recurValue = [...form.weekdays].sort((a, b) => a - b).join(',')
  } else if (form.recurType === 'MONTHLY') {
    recurValue = String(form.monthDay)
  }

  return {
    name: form.name.trim(),
    enabled: form.enabled,
    taskType: 'PLAN' as const,
    recurType: form.recurType,
    recurValue,
    runTime: form.runTime || null,
    action: form.recurType === 'DELIVERY' ? 'WATCH' as const : form.action,
    stockCode: form.recurType === 'DELIVERY' ? '' : form.stockCode.trim(),
    stockName: form.recurType === 'DELIVERY' ? '' : form.stockName.trim(),
    priority: form.priority,
    color: form.color,
    content: form.recurType === 'DELIVERY' ? undefined : form.content,
    note: form.recurType === 'DELIVERY' ? undefined : form.note,
  }
}

async function handleFormSave() {
  // Element Plus validate 成功可能 resolve undefined；不能用 if (!valid) 判断
  if (!formRef.value) {
    ElMessage.error('表单未就绪，请关闭后重试')
    return
  }
  try {
    await formRef.value.validate()
  } catch {
    ElMessage.warning('请完善表单必填项')
    return
  }

  saving.value = true
  try {
    const payload = buildPayload()
    if (isEditing.value && editingId.value != null) {
      const res = await updateScheduledPlan(editingId.value, payload)
      if (res.code !== 0) {
        ElMessage.error(res.message || '更新失败')
        return
      }
      ElMessage.success('更新成功')
    } else {
      const res = await createScheduledPlan(payload)
      if (res.code !== 0) {
        ElMessage.error(res.message || '创建失败')
        return
      }
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    await loadData()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败，请重试')
  } finally {
    saving.value = false
  }
}

/** 删除 */
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ScheduledPlan | null>(null)
const deleteMessage = computed(() =>
  deleteTarget.value ? `确认删除定时规则「${deleteTarget.value.name}」？` : '',
)

function handleDelete(row: ScheduledPlan) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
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
