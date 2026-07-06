<!--
 * WeeklyPlanDialog 计划编辑弹窗
 * 所属月份默认当前月
 * 基于 EditDialog + BaseForm 实现，保留原有交互与数据转换逻辑
-->
<template>
  <EditDialog
    :model-value="modelValue"
    :is-edit="isEdit"
    edit-title="编辑计划"
    create-title="新建计划"
    width="500px"
    :fields="fields"
    :model="form"
    :rules="rules"
    :submitting="submitting"
    label-width="100px"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  >
    <!-- 股票代码：保留 maxlength=6 输入限制 -->
    <template #field-stockCode="{ model }">
      <el-input v-model="model.stockCode" placeholder="6位股票代码" maxlength="6" />
    </template>
    <!-- 所属月份：自定义年+月组合控件 -->
    <template #field-planYear="{ model }">
      <div style="display: flex; gap: 8px;">
        <el-input-number v-model="model.planYear" :min="2026" :max="2030" style="width: 120px;" />
        <span style="line-height: 32px;">年</span>
        <el-select v-model="model.planMonth" style="width: 100px;">
          <el-option v-for="m in 12" :key="m" :label="`${m}月`" :value="m" />
        </el-select>
      </div>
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
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: WeeklyPlanDto]
}>()

const isEdit = ref(false)
const submitting = ref(false)
const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = now.getMonth() + 1

/* 表单数据 */
const form = reactive({
  stockCode: '', stockName: '', action: 'BUY' as 'BUY' | 'SELL' | 'WATCH',
  targetPrice: 0, planYear: currentYear, planMonth: currentMonth, note: '',
})

/**
 * 字段配置：通过 FieldConfig 声明表单字段
 * stockCode、planYear 通过插槽自定义控件
 */
const fields: FieldConfig[] = [
  { prop: 'stockCode', label: '股票代码', type: 'input', placeholder: '6位股票代码' },
  { prop: 'stockName', label: '股票名称', type: 'input', placeholder: '股票名称' },
  {
    prop: 'action', label: '操作方向', type: 'select',
    options: [
      { label: '买入', value: 'BUY' },
      { label: '卖出', value: 'SELL' },
      { label: '观望', value: 'WATCH' },
    ],
  },
  { prop: 'targetPrice', label: '目标价格', type: 'number', min: 0, precision: 3, step: 0.01 },
  { prop: 'planYear', label: '所属月份', type: 'input' },
  { prop: 'note', label: '备注', type: 'textarea', rows: 2, placeholder: '计划备注' },
]

/* 校验规则 */
const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
  action: [{ required: true, message: '请选择操作方向', trigger: 'change' }],
}

/* 监听弹窗显示：同步表单数据 */
watch(() => props.modelValue, (v) => {
  if (v) {
    isEdit.value = !!props.plan
    if (props.plan) {
      form.stockCode = props.plan.stockCode
      form.stockName = props.plan.stockName
      form.action = props.plan.action
      form.targetPrice = props.plan.targetPrice || 0
      form.planYear = props.plan.planYear
      form.planMonth = props.plan.planMonth
      form.note = props.plan.note || ''
    } else {
      form.stockCode = ''
      form.stockName = ''
      form.action = 'BUY'
      form.targetPrice = 0
      form.planYear = currentYear
      form.planMonth = currentMonth
      form.note = ''
    }
  }
})

/**
 * 提交确认：EditDialog 校验通过后回调
 * 对数据做转换后 emit 给父组件，保持与原逻辑一致
 */
function handleConfirm(data: Record<string, any>) {
  emit('confirm', {
    stockCode: String(data.stockCode || '').padStart(6, '0'),
    stockName: data.stockName,
    action: data.action,
    targetPrice: data.targetPrice > 0 ? data.targetPrice : undefined,
    planYear: data.planYear,
    planMonth: data.planMonth,
    note: data.note || undefined,
  } as WeeklyPlanDto)
}
</script>
