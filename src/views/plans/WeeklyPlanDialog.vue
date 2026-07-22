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
    :columns="1"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="handleConfirm"
  >
    <!-- 模板选择（仅在新增时显示） -->
    <template #field-planType="{ model }">
      <el-select v-if="!isEdit" v-model="selectedTemplate" value-key="type" placeholder="选择模板快速填充" clearable @change="handleTemplateChange" style="width: 100%;">
        <el-option
          v-for="tpl in templates"
          :key="tpl.type"
          :label="tpl.name"
          :value="tpl"
        />
      </el-select>
      <span v-else class="empty-value">{{ model.planType || '-' }}</span>
    </template>

    <!-- 股票选择：输入框样式触发弹出框 -->
    <template #field-stockCode="{ model }">
      <el-input
        :model-value="model.stockCode && model.stockName ? `${model.stockName} (${model.stockCode})` : ''"
        placeholder="请选择股票"
        readonly
        @click="stockPickerVisible = true"
        style="cursor: pointer;"
      >
        <template #suffix>
          <el-icon><ArrowDown /></el-icon>
        </template>
      </el-input>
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

  <!-- 股池选择弹出框（放在 EditDialog 外部） -->
  <StockPickerDialog
    v-model="stockPickerVisible"
    @confirm="handleStockSelected"
  />
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import { EditDialog, StockPickerDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { WeeklyPlan, WeeklyPlanDto, PlanTemplate } from '@/types'
import { getPlanTemplates } from '@/api/planTemplate'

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
const templates = ref<PlanTemplate[]>([])
const selectedTemplate = ref<PlanTemplate | null>(null)
const stockPickerVisible = ref(false)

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
  planType: '',
})

const fields: FieldConfig[] = [
  { prop: 'planType', label: '选择模板', type: 'input', placeholder: '选择模板快速填充' },
  { prop: 'stockCode', label: '股票', type: 'input', placeholder: '点击选择股票' },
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
  action: [{ required: true, message: '请选择操作方向', trigger: 'change' }],
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  content: [{ required: true, message: '请输入计划内容', trigger: 'blur' }],
}

function disabledDate(time: Date) {
  return time.getTime() < Date.now() - 365 * 24 * 60 * 60 * 1000
}

/** 选择模板后自动填充字段 */
function handleTemplateChange(tpl: PlanTemplate | null) {
  if (!tpl) return
  form.action = tpl.action
  form.priority = tpl.priority
  form.color = tpl.color
  updateContentFromTemplate(tpl)
  form.note = tpl.note || ''
}

/** 股池选择确认 */
function handleStockSelected(stock: { stockCode: string; stockName: string }) {
  form.stockCode = stock.stockCode
  form.stockName = stock.stockName
  // 如果已选模板，重新填充 content 占位符
  if (selectedTemplate.value) {
    updateContentFromTemplate(selectedTemplate.value)
  }
  stockPickerVisible.value = false
}

/** 根据模板和当前表单数据填充 content */
function updateContentFromTemplate(tpl: PlanTemplate) {
  form.content = tpl.content
    ? tpl.content
        .replace('{stockName}', form.stockName || '')
        .replace('{stockCode}', form.stockCode || '')
        .replace('{targetPrice}', String(form.targetPrice || 0))
    : ''
}

watch(() => props.modelValue, (v) => {
  if (v) {
    isEdit.value = !!props.plan
    // 加载模板列表
    getPlanTemplates().then(res => {
      templates.value = res.data || []
    }).catch(() => {})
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
      form.planType = props.plan.planType || ''
      selectedTemplate.value = null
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
      form.planType = ''
      selectedTemplate.value = null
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
    planType: selectedTemplate.value?.type || undefined,
  } as WeeklyPlanDto)
}
</script>

<style scoped>
.empty-value {
  color: var(--text-secondary);
  font-size: 13px;
}
</style>