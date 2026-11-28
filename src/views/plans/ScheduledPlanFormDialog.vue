<!--
 * ScheduledPlanFormDialog 定时计划新建/编辑弹窗（共享组件）
 * 供「定时计划」页(ScheduledPlans.vue) 与「计划日历」页(Calendar.vue) 复用
 * 支持：每周多选 / 每月多选日期 / 提前一个工作日提醒
-->
<template>
  <EditDialog
    :model-value="modelValue"
    :is-edit="isEdit"
    edit-title="编辑定时计划"
    create-title="新建定时计划"
    width="560px"
    :submitting="saving"
    label-width="100px"
    @confirm="handleConfirm"
    @update:model-value="emit('update:modelValue', $event)"
    @close="resetForm"
  >
    <template #form>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px" size="small">
        <el-form-item label="规则名称" prop="name">
          <el-input v-model="form.name" maxlength="64" placeholder="如：每月14日检查持仓" />
        </el-form-item>
        <el-form-item label="任务类型" prop="taskType">
          <el-select v-model="form.taskType" style="width: 100%;" @change="onTaskTypeChange">
            <el-option label="计划待办" value="PLAN" />
            <el-option label="刷新热点风向" value="HOTSPOT_REFRESH" />
            <el-option label="盘中AI分析" value="AI_ANALYSIS" />
            <el-option label="周复盘" value="WEEKLY_ANALYSIS" />
            <el-option label="月复盘" value="MONTHLY_ANALYSIS" />
          </el-select>
        </el-form-item>

        <template v-if="form.taskType === 'AI_ANALYSIS'">
          <el-form-item label="周期类型">
            <el-input model-value="交易日（周一至周五）" disabled />
          </el-form-item>
          <el-form-item label="执行时刻" prop="runTime">
            <el-time-select
              v-model="form.runTime"
              start="09:30"
              step="00:05"
              end="15:00"
              placeholder="选择时刻"
              style="width: 100%;"
            />
          </el-form-item>
          <el-form-item label="提示词模板" prop="aiTemplate">
            <el-input
              v-model="form.aiTemplate"
              type="textarea"
              :rows="8"
              maxlength="5000"
              show-word-limit
              placeholder="自定义 AI 提示词模板（systemPrompt），需约束 AI 按固定 JSON 信封返回"
            />
          </el-form-item>
          <el-form-item label="说明">
            <span style="font-size: 13px; color: var(--text-secondary);">
              交易日到点调用该提示词做盯盘方向分析，仅 A 股开盘执行；结果展示在热点风向「今天」页签。
            </span>
          </el-form-item>
        </template>

        <template v-else-if="form.taskType === 'HOTSPOT_REFRESH'">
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

        <template v-else-if="form.taskType === 'WEEKLY_ANALYSIS' || form.taskType === 'MONTHLY_ANALYSIS'">
          <el-form-item label="周期类型">
            <el-input :model-value="form.taskType === 'MONTHLY_ANALYSIS' ? '每月首个交易日' : '交易日（周一至周五）'" disabled />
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
          <el-form-item label="说明">
            <span style="font-size: 13px; color: var(--text-secondary);">
              {{ form.taskType === 'MONTHLY_ANALYSIS'
                ? '每月首个交易日自动生成月复盘（热点板块/自选池统计/未来事件），写入复盘报告。'
                : '每交易日自动生成周复盘（热点板块/自选池统计/未来事件），写入复盘报告。' }}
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
          <el-form-item v-if="form.recurType === 'MONTHLY'" label="每月日期" prop="monthDays">
            <el-checkbox-group v-model="form.monthDays" class="month-day-group">
              <el-checkbox v-for="d in 31" :key="d" :value="d">{{ d }}</el-checkbox>
            </el-checkbox-group>
            <span class="form-hint">按每月日期自然生成；若为周六/周日，将额外在周四、周五生成提前提醒</span>
          </el-form-item>
          <el-form-item v-if="form.recurType === 'DELIVERY'" label="说明">
            <span style="font-size: 13px; color: var(--text-secondary);">
              {{ deliveryDesc }}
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
          <el-form-item v-if="form.recurType === 'MONTHLY'" label="提前提醒">
            <el-switch v-model="form.remindWorkdayBefore" />
            <span class="form-hint">在任务日前一个工作日生成提醒计划</span>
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
                <el-form-item>
                  <el-input v-model="form.stockCode" placeholder="股票代码（可选）" maxlength="10" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <el-input v-model="form.stockName" placeholder="股票名称（可选）" maxlength="32" />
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
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import { createScheduledPlan, updateScheduledPlan } from '@/api/scheduledPlan'
import type { ScheduledPlan, ScheduledRecurType, ScheduledTaskType, WeeklyPlanAction } from '@/types'

defineOptions({ name: 'ScheduledPlanFormDialog' })

const props = withDefaults(defineProps<{
  modelValue: boolean
  /** 编辑对象（传入则为编辑模式） */
  plan?: ScheduledPlan | null
  /** 新建模式的默认值（用于日历入口预填每月 14/17/28/29） */
  defaults?: Partial<{ recurType: ScheduledRecurType; monthDays: number[] }>
}>(), {
  plan: null,
  defaults: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  /** 保存成功后触发（已含成功提示与关闭） */
  saved: []
}>()

const isEdit = computed(() => !!props.plan)
const editingId = ref<number | null>(null)
const saving = ref(false)
const formRef = ref<FormInstance>()

interface FormModel {
  name: string
  enabled: boolean
  taskType: ScheduledTaskType
  recurType: ScheduledRecurType
  runTime: string
  hotspotPeriod: 'today' | 'week' | 'month' | 'all'
  /** 盘中AI分析：自定义提示词模板 */
  aiTemplate: string
  weekdays: number[]
  monthDays: number[]
  remindWorkdayBefore: boolean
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
    aiTemplate: '',
    weekdays: [1],
    monthDays: [],
    remindWorkdayBefore: false,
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
        if ((form.taskType === 'HOTSPOT_REFRESH' || form.taskType === 'AI_ANALYSIS') && !form.runTime) {
          cb(new Error('请选择执行时刻'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
  aiTemplate: [
    {
      validator: (_r, _v, cb) => {
        if (form.taskType === 'AI_ANALYSIS' && !form.aiTemplate.trim()) {
          cb(new Error('请填写AI提示词模板'))
        } else cb()
      },
      trigger: 'blur',
    },
  ],
  weekdays: [
    {
      validator: (_r, _v, cb) => {
        if (form.recurType === 'WEEKLY' && (!form.weekdays || form.weekdays.length === 0)) {
          cb(new Error('请选择至少一个星期'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
  monthDays: [
    {
      validator: (_r, _v, cb) => {
        if (form.recurType === 'MONTHLY' && (!form.monthDays || form.monthDays.length === 0)) {
          cb(new Error('请选择至少一个每月日期'))
        } else cb()
      },
      trigger: 'change',
    },
  ],
}

const weekdayOptions = [
  { label: '周一', value: 1 },
  { label: '周二', value: 2 },
  { label: '周三', value: 3 },
  { label: '周四', value: 4 },
  { label: '周五', value: 5 },
  { label: '周六', value: 6 },
  { label: '周日', value: 7 },
]

/** 交割日类型 → 名称 映射（与后端 deliveryCalendars 保持一致） */
const DELIVERY_TYPES: Record<string, string> = {
  INDEX_FUTURES: '股指期货交割日',
  ETF_OPTIONS: 'ETF期权交割日',
  A50: '富时A50交割日',
}

/** DELIVERY 说明文案：内置规则按 deliveryType 显示对应交割日，自建显示默认文案 */
const deliveryDesc = computed(() => {
  const typeName = props.plan?.deliveryType ? DELIVERY_TYPES[props.plan.deliveryType] : undefined
  if (typeName) return `自动生成当月「${typeName}」的仓位控制提醒；可在定时计划页独立启停/删除`
  return '每月自动生成当月全部交割日（股指/ETF期权/A50）的仓位控制提醒'
})

function onTaskTypeChange() {
  if (form.taskType === 'HOTSPOT_REFRESH') {
    form.recurType = 'WORKDAY'
    if (!form.runTime) form.runTime = '10:00'
    form.hotspotPeriod = form.hotspotPeriod || 'today'
  }
  if (form.taskType === 'AI_ANALYSIS') {
    form.recurType = 'WORKDAY'
    if (!form.runTime) form.runTime = '09:35'
  }
  if (form.taskType === 'WEEKLY_ANALYSIS' || form.taskType === 'MONTHLY_ANALYSIS') {
    form.recurType = 'WORKDAY'
    if (!form.runTime) form.runTime = '10:00'
  }
  formRef.value?.clearValidate()
}

function onRecurTypeChange() {
  formRef.value?.clearValidate(['weekdays', 'monthDays'])
}

/** 打开时按「编辑对象 / 新建默认值」初始化表单 */
watch(
  () => props.modelValue,
  (v) => {
    if (!v) return
    Object.assign(form, emptyForm())
    if (props.plan) {
      editingId.value = props.plan.id
      form.name = props.plan.name
      form.enabled = props.plan.enabled
      form.taskType = (props.plan.taskType || 'PLAN') as ScheduledTaskType
      form.recurType = props.plan.recurType
      form.runTime = props.plan.runTime || ''
      form.action = props.plan.action
      form.stockCode = props.plan.stockCode || ''
      form.stockName = props.plan.stockName || ''
      form.priority = (props.plan.priority as 1 | 2 | 3) || 2
      form.color = props.plan.color || '#409eff'
      form.content = props.plan.content || ''
      form.note = props.plan.note || ''
      form.remindWorkdayBefore = !!props.plan.remindWorkdayBefore
      form.aiTemplate = props.plan.aiTemplate || ''
      if (form.taskType === 'HOTSPOT_REFRESH') {
        form.hotspotPeriod = (['today', 'week', 'month', 'all'].includes(props.plan.recurValue)
          ? props.plan.recurValue
          : 'today') as FormModel['hotspotPeriod']
        form.recurType = 'WORKDAY'
        if (!form.runTime) form.runTime = '10:00'
      } else if (props.plan.recurType === 'WEEKLY') {
        form.weekdays = (props.plan.recurValue || '')
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => n >= 1 && n <= 7)
      } else if (props.plan.recurType === 'MONTHLY') {
        form.monthDays = (props.plan.recurValue || '')
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => n >= 1 && n <= 31)
      }
    } else if (props.defaults?.recurType) {
      form.recurType = props.defaults.recurType
      if (props.defaults.monthDays?.length) form.monthDays = [...props.defaults.monthDays]
    }
    formRef.value?.clearValidate()
  },
)

function resetForm() {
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
      remindWorkdayBefore: false,
    }
  }

  if (form.taskType === 'AI_ANALYSIS') {
    return {
      name: form.name.trim(),
      enabled: form.enabled,
      taskType: 'AI_ANALYSIS' as const,
      recurType: 'WORKDAY' as const,
      recurValue: '',
      runTime: form.runTime,
      aiTemplate: form.aiTemplate.trim(),
      action: 'WATCH' as const,
      stockCode: '',
      stockName: '',
      remindWorkdayBefore: false,
    }
  }

  let recurValue = ''
  if (form.recurType === 'WEEKLY') {
    recurValue = [...form.weekdays].sort((a, b) => a - b).join(',')
  } else if (form.recurType === 'MONTHLY') {
    recurValue = [...form.monthDays].sort((a, b) => a - b).join(',')
  }

  return {
    name: form.name.trim(),
    enabled: form.enabled,
    taskType: 'PLAN' as const,
    recurType: form.recurType,
    recurValue,
    runTime: form.runTime || null,
    remindWorkdayBefore: form.remindWorkdayBefore,
    action: form.recurType === 'DELIVERY' ? ('WATCH' as const) : form.action,
    stockCode: form.recurType === 'DELIVERY' ? '' : form.stockCode.trim(),
    stockName: form.recurType === 'DELIVERY' ? '' : form.stockName.trim(),
    priority: form.priority,
    color: form.color,
    content: form.recurType === 'DELIVERY' ? undefined : form.content,
    note: form.recurType === 'DELIVERY' ? undefined : form.note,
  }
}

async function handleConfirm() {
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
    if (isEdit.value && editingId.value != null) {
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
    emit('update:modelValue', false)
    emit('saved')
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败，请重试')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
/* 每月日期多选：网格排布，避免 31 个选项过长 */
.month-day-group {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  width: 100%;
}
.month-day-group .el-checkbox {
  margin-right: 0;
  width: 36px;
}
.form-hint {
  margin-left: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}
</style>
