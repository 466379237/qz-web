<!--
 * WeeklyPlanDialog 计划编辑弹窗
 * 支持新增/编辑计划，可指定计划日期
 * 基于 EditDialog + 自定义表单布局实现
 * 字段集统一自 PlanFormDialog（复盘管理使用），保留股票特有字段
-->
<template>
  <EditDialog
    :model-value="modelValue"
    :is-edit="isEdit"
    edit-title="编辑计划"
    create-title="新建计划"
    width="550px"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="90px"
    :columns="3"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  >
    <!-- 股票代码：自定义输入框，maxlength=6 -->
    <template #field-stockCode="{ model }">
      <el-input v-model="model.stockCode" placeholder="6位股票代码" maxlength="6" />
    </template>

    <!-- 计划日期：日期选择器 -->
    <template #field-planDate="{ model }">
      <el-date-picker
        v-model="model.planDate"
        type="date"
        placeholder="选择计划日期"
        value-format="YYYY-MM-DD"
        style="width: 100%;"
        :disabled-date="disabledDate"
      />
    </template>

    <!-- 颜色：颜色选择器（BaseForm 不支持 color 类型） -->
    <template #field-color="{ model }">
      <el-color-picker v-model="model.color" show-alpha />
    </template>

    <!-- 计划内容：在自定义插槽中标记为必填（footer 不满足时用红色提示） -->
    <template #field-content="{ model }">
      <el-input v-model="model.content" placeholder="计划详细内容" />
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { WeeklyPlan, WeeklyPlanDto } from '@/types'

const props = defineProps<{
  modelValue: boolean
  plan?: WeeklyPlan | null
  defaultDate?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: WeeklyPlanDto]
}>()

const isEdit = ref(false)
const submitting = ref(false)
const now = new Date()

const form = reactive({
  stockCode: '',
  stockName: '',
  action: 'BUY' as 'BUY' | 'SELL' | 'WATCH',
  targetPrice: 0,
  /** 优先级 1=高 2=中 3=低 */
  priority: 2 as 1 | 2 | 3,
  planDate: '',
  status: 'todo' as string,
  color: '#409eff',
  content: '',
  note: '',
})

const fields: FieldConfig[] = [
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '6位股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', placeholder: '股票名称' },
  {
    prop: 'action', label: '操作方向', type: 'select',
    options: [
      { label: '买入', value: 'BUY' },
      { label: '卖出', value: 'SELL' },
      { label: '关注', value: 'WATCH' },
    ],
  },
  { prop: 'targetPrice', label: '目标价格', type: 'number', min: 0, precision: 3, step: 0.01 },
  {
    prop: 'priority', label: '优先级', type: 'select',
    options: [
      { label: '高', value: 1 },
      { label: '中', value: 2 },
      { label: '低', value: 3 },
    ],
  },
  { prop: 'planDate', label: '计划日期', type: 'input', placeholder: '选择日期' },
  {
    prop: 'status', label: '状态', type: 'select',
    options: [
      { label: '待办', value: 'todo' },
      { label: '已完成', value: 'done' },
      { label: '已取消', value: 'cancelled' },
    ],
  },
  { prop: 'color', label: '颜色', type: 'input', placeholder: '选择颜色' },
  { prop: 'content', label: '计划内容', type: 'input', placeholder: '计划详细内容' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '计划备注' },
]

const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
  action: [{ required: true, message: '请选择操作方向', trigger: 'change' }],
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  content: [{ required: true, message: '请输入计划内容', trigger: 'blur' }],
}

function disabledDate(time: Date) {
  return time.getTime() < Date.now() - 365 * 24 * 60 * 60 * 1000
}

watch(() => props.modelValue, (v) => {
  if (v) {
    isEdit.value = !!props.plan
    if (props.plan) {
      form.stockCode = props.plan.stockCode
      form.stockName = props.plan.stockName
      form.action = props.plan.action
      form.targetPrice = props.plan.targetPrice || 0
      form.priority = props.plan.priority || 2
      form.planDate = props.plan.planDate || ''
      form.status = props.plan.status || 'todo'
      form.color = props.plan.color || '#409eff'
      form.content = props.plan.content || ''
      form.note = props.plan.note || ''
    } else {
      form.stockCode = ''
      form.stockName = ''
      form.action = 'BUY'
      form.targetPrice = 0
      form.priority = 2
      form.planDate = props.defaultDate || now.toISOString().slice(0, 10)
      form.status = 'todo'
      form.color = '#409eff'
      form.content = ''
      form.note = ''
    }
  }
})

function handleConfirm(data: Record<string, any>) {
  const planDate = data.planDate as string
  const dateObj = planDate ? new Date(planDate) : new Date()
  emit('confirm', {
    stockCode: String(data.stockCode || '').padStart(6, '0'),
    stockName: data.stockName,
    action: data.action,
    targetPrice: data.targetPrice > 0 ? data.targetPrice : undefined,
    priority: data.priority || 2,
    planDate: planDate,
    planYear: dateObj.getFullYear(),
    planMonth: dateObj.getMonth() + 1,
    content: data.content || undefined,
    status: data.status || 'todo',
    color: data.color || '#409eff',
    note: data.note || undefined,
  } as WeeklyPlanDto)
}
</script>
