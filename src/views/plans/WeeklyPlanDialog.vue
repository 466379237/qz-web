<!--
 * WeeklyPlanDialog 计划编辑弹窗
 * 支持新增/编辑计划，可指定计划日期
 * 基于 EditDialog + 自定义表单布局实现
 * 字段集统一自 PlanFormDialog（复盘管理使用），保留股票特有字段
 * 支持单日/日期范围（多天计划），编辑模式支持组计划同步更新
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

    <!-- 股票选择：输入框样式触发弹出框（非必填，可清空） -->
    <template #field-stockCode="{ model }">
      <div class="stock-field">
        <el-input
          :model-value="model.stockCode && model.stockName ? `${model.stockName} (${model.stockCode})` : ''"
          placeholder="点击选择股票（可选）"
          readonly
          @click="stockPickerVisible = true"
          style="cursor: pointer; flex: 1;"
        >
          <template #suffix>
            <el-icon><ArrowDown /></el-icon>
          </template>
        </el-input>
        <el-button v-if="model.stockCode" link type="danger" @click="clearStock">清空</el-button>
      </div>
    </template>

    <!-- 计划日期：使用日期区间 -->
    <template #field-planDate="{ model }">
      <el-date-picker
        v-model="dateRange"
        type="daterange"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        value-format="YYYY-MM-DD"
        :disabled-date="disabledDate"
        @change="handleDateRangeChange"
        style="width: 100%;"
      />
      <div v-if="isEdit && groupId" class="group-edit-tip">
        组计划编辑：修改将同步更新组内所有 {{ groupPlanCount }} 条记录
      </div>
    </template>

    <!-- 颜色：颜色选择器 -->
    <template #field-color="{ model }">
      <el-color-picker v-model="model.color" show-alpha />
    </template>

    <!-- 计划内容 -->
    <template #field-content="{ model }">
      <el-input v-model="model.content" type="textarea" :rows="3" placeholder="计划详细内容" />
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
import { ElMessage } from 'element-plus'
import type { FormRules } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import { EditDialog, StockPickerDialog } from '@/components/base'
import type { FieldConfig } from '@/components/base'
import type { WeeklyPlan, WeeklyPlanDto, PlanTemplate } from '@/types'
import { getPlanTemplates } from '@/api/planTemplate'

const props = defineProps<{
  modelValue: boolean
  /** 单条计划编辑时传入；组计划编辑时传入组内任一记录（含 groupId） */
  plan?: WeeklyPlan | null
  defaultDate?: string
  /** 组计划详情（编辑组计划时传入，用于回显日期范围和组内记录数） */
  planGroup?: WeeklyPlan[] | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  /** 单条/单日计划提交 */
  confirm: [data: WeeklyPlanDto]
  /** 组计划同步更新提交（携带 groupId） */
  'confirm-group': [groupId: string, data: WeeklyPlanDto]
}>()

const isEdit = ref(false)
const submitting = ref(false)
const templates = ref<PlanTemplate[]>([])
const selectedTemplate = ref<PlanTemplate | null>(null)
const stockPickerVisible = ref(false)

// 多天计划相关状态
const dateRange = ref<[string, string] | null>(null)
const groupId = ref<string>('')
const groupPlanCount = ref(0)

const form = reactive({
  stockCode: '',
  stockName: '',
  title: '',
  action: 'BUY' as 'BUY' | 'SELL' | 'WATCH',
  /** 优先级 1=高 2=中 3=低 */
  priority: 2 as 1 | 2 | 3,
  planDate: '',
  /** 多天计划结束日期（含），与 planDate 同时传表示日期范围 */
  planEndDate: '',
  /** 计划状态：PENDING/EXECUTED/REVIEWED/CANCELLED/SKIPPED */
  status: 'PENDING' as string,
  color: '#409eff',
  content: '',
  planType: '',
})

const fields: FieldConfig[] = [
  { prop: 'planType', label: '选择模板', type: 'input', placeholder: '选择模板快速填充' },
  { prop: 'title', label: '计划标题', type: 'input', placeholder: '请输入计划标题' },
  { prop: 'stockCode', label: '股票', type: 'input', placeholder: '点击选择股票（可选）' },
  {
    prop: 'action', label: '操作方向', type: 'select',
    options: [
      { label: '买入', value: 'BUY' },
      { label: '卖出', value: 'SELL' },
      { label: '关注', value: 'WATCH' },
    ],
  },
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
      { label: '待执行', value: 'PENDING' },
      { label: '已执行', value: 'EXECUTED' },
      { label: '已复盘', value: 'REVIEWED' },
      { label: '已取消', value: 'CANCELLED' },
      { label: '已跳过', value: 'SKIPPED' },
    ],
  },
  { prop: 'color', label: '颜色', type: 'input', placeholder: '选择颜色' },
  { prop: 'content', label: '计划内容', type: 'input', placeholder: '计划详细内容' },
]

const rules: FormRules = {
  title: [{ required: true, message: '请输入计划标题', trigger: 'blur' }],
  action: [{ required: true, message: '请选择操作方向', trigger: 'change' }],
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  content: [{ required: true, message: '请输入计划内容', trigger: 'blur' }],
}

function disabledDate(time: Date) {
  return time.getTime() < Date.now() - 365 * 24 * 60 * 60 * 1000
}

/** 日期范围变更：同步到 form.planDate / form.planEndDate */
function handleDateRangeChange(val: [string, string] | null) {
  if (val && val.length === 2) {
    form.planDate = val[0]
    form.planEndDate = val[1]
  } else {
    form.planEndDate = ''
  }
}

/** 清空股票选择 */
function clearStock() {
  form.stockCode = ''
  form.stockName = ''
}

/** 选择模板后自动填充字段 */
function handleTemplateChange(tpl: PlanTemplate | null) {
  if (!tpl) return
  form.action = tpl.action
  form.priority = tpl.priority
  form.color = tpl.color
  updateContentFromTemplate(tpl)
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
  // 本弹窗没有目标价输入项：整体去掉「目标价 ¥{targetPrice}」/「{targetPrice}%」片段，
  // 既不留下占位符，也不像原来那样恒替换成 0
  form.content = tpl.content
    ? tpl.content
        .replace('{stockName}', form.stockName || '')
        .replace('{stockCode}', form.stockCode || '')
        .replace(/[，,]?\s*目标价\s*¥?\{targetPrice\}/g, '')
        .replace(/\s*\{targetPrice\}%\s*/g, '')
    : ''
}

watch(() => props.modelValue, (v) => {
  if (v) {
    isEdit.value = !!props.plan
    // 加载模板列表（可选增强项，失败不阻塞弹窗主流程）
    getPlanTemplates().then(res => {
      templates.value = res.data || []
    }).catch((e) => {
      console.error('加载计划模板失败', e)
    })

    // 重置组计划状态
    groupId.value = ''
    groupPlanCount.value = 0

    if (props.plan) {
      // 编辑模式
      form.stockCode = props.plan.stockCode
      form.stockName = props.plan.stockName
      form.title = props.plan.title || props.plan.stockName || ''
      form.action = props.plan.action
      form.priority = props.plan.priority || 2
      form.planDate = props.plan.planDate || ''
      form.status = props.plan.status || 'PENDING'
      form.color = props.plan.color || '#409eff'
      form.content = props.plan.content || ''
      form.planType = props.plan.planType || ''
      selectedTemplate.value = null

      // 特殊处理：POS_CTRL 计划
      if (props.plan.stockCode === 'POS_CTRL') {
        // 将 stockName 作为 title，清空股票字段
        form.title = props.plan.stockName || '仓位控制'
        form.stockCode = ''
        form.stockName = ''
      }

      // 组计划编辑模式
      if (props.plan.groupId && props.planGroup && props.planGroup.length > 0) {
        groupId.value = props.plan.groupId
        groupPlanCount.value = props.planGroup.length
        // 取组内首条和末条 planDate 作为日期范围
        const first = props.planGroup[0]
        const last = props.planGroup[props.planGroup.length - 1]
        form.planDate = first.planDate || ''
        form.planEndDate = last.planDate || ''
        // 组计划编辑时回显日期范围
        dateRange.value = [form.planDate, form.planEndDate || form.planDate]
      } else {
        // 单条计划编辑：日期范围即单日
        form.planEndDate = form.planDate
        dateRange.value = [form.planDate, form.planDate]
      }
    } else {
      // 新建模式
      form.stockCode = ''
      form.stockName = ''
      form.title = ''
      form.action = 'BUY'
      form.priority = 2
      // 默认日期区间：开始和结束均为当天
      const today = new Date().toISOString().slice(0, 10)
      form.planDate = today
      form.planEndDate = today
      form.status = 'PENDING'
      form.color = '#409eff'
      form.content = ''
      form.planType = ''
      selectedTemplate.value = null
      dateRange.value = [today, today]
    }
  }
})

function handleConfirm(data: Record<string, any>) {
  const planDate = data.planDate as string
  const dateObj = planDate ? new Date(planDate) : new Date()

  const payload: WeeklyPlanDto = {
    stockCode: data.stockCode ? String(data.stockCode).padStart(6, '0') : '',
    stockName: data.stockName || '',
    title: data.title || data.stockName || '',
    action: data.action,
    priority: data.priority || 2,
    planDate: planDate,
    planEndDate: form.planEndDate || undefined,
    planYear: dateObj.getFullYear(),
    planMonth: dateObj.getMonth() + 1,
    content: data.content || undefined,
    status: data.status || 'PENDING',
    color: data.color || '#409eff',
    planType: selectedTemplate.value?.type || data.planType || undefined,
  }

  // 组计划编辑模式：emit confirm-group 事件
  if (isEdit.value && groupId.value) {
    emit('confirm-group', groupId.value, payload)
  } else {
    emit('confirm', payload)
  }
}
</script>

<style scoped>
.empty-value {
  color: var(--text-secondary);
  font-size: 13px;
}

.stock-field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.group-edit-tip {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-color-danger);
  line-height: 1.4;
}
</style>
