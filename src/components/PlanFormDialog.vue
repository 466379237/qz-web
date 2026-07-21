<!--
 * PlanFormDialog 计划表单弹窗
 * 字段：优先级、计划日期、标题（默认取股票名）、事件内容、状态、颜色、备注
 * 数据提交至 weeklyPlans API（写入 weekly_plans 表）
-->
<template>
  <EditDialog
    v-model="visible"
    title="添加计划"
    width="550px"
    :submitting="submitting"
    @confirm="handleConfirm"
  >
    <template #form>
      <el-form :model="form" :rules="rules" ref="formRef" label-width="80px" size="small">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="优先级" prop="priority">
              <el-select v-model="form.priority" style="width: 100%;">
                <el-option label="高" :value="1" />
                <el-option label="中" :value="2" />
                <el-option label="低" :value="3" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="计划日期" prop="planDate">
              <el-date-picker
                v-model="form.planDate"
                type="date"
                format="YYYY-MM-DD"
                value-format="YYYY-MM-DD"
                placeholder="选择日期"
                style="width: 100%;"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="状态" prop="status">
              <el-select v-model="form.status" style="width: 100%;">
                <el-option label="待办" value="todo" />
                <el-option label="已完成" value="done" />
                <el-option label="已取消" value="cancelled" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="16">
            <el-form-item label="标题" prop="title">
              <el-input v-model="form.title" placeholder="计划标题" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="颜色" prop="color">
              <el-color-picker v-model="form.color" show-alpha />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="计划内容" prop="content">
          <el-input v-model="form.content" placeholder="计划详细内容" />
        </el-form-item>
        <el-form-item label="备注" prop="note">
          <el-input v-model="form.note" type="textarea" :rows="2" placeholder="备注信息（可选）" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
/**
 * PlanFormDialog 计划表单弹窗
 * @prop modelValue - 是否显示（v-model）
 * @prop stockCode - 股票代码（必传）
 * @prop stockName - 股票名称（用于自动填充标题）
 * @emit confirm - 确认回调，返回周计划表单数据
 */
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormRules } from 'element-plus'
import type { WeeklyPlanDto } from '@/types'
import { EditDialog } from '@/components/base'

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode: string
  /** 当前股票名称，用于自动填充标题 */
  stockName?: string
  /** 提交中状态（由父组件控制） */
  loading?: boolean
}>(), {
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: WeeklyPlanDto]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) resetForm()
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

/** 表单数据 */
const form = reactive({
  priority: 2 as 1 | 2 | 3,
  planDate: '' as string,
  title: '',
  content: '',
  status: 'todo' as string,
  color: '#409eff',
  note: '',
})

/** 校验规则 */
const rules: FormRules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  content: [{ required: true, message: '请输入计划内容', trigger: 'blur' }],
}

/** 获取下一个工作日（周一至周五） */
function getNextWorkday(): string {
  const d = new Date()
  // 先加一天，遇周末则调到周一
  d.setDate(d.getDate() + 1)
  const day = d.getDay()
  if (day === 0) d.setDate(d.getDate() + 1)    // 周日 → 周一
  else if (day === 6) d.setDate(d.getDate() + 2)  // 周六 → 周一
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 重置表单 */
function resetForm() {
  form.priority = 2
  form.planDate = getNextWorkday()
  form.title = props.stockName || ''
  form.content = ''
  form.status = 'todo'
  form.color = '#409eff'
  form.note = ''
}

/** 确认提交 - 由 EditDialog 的 @confirm 触发 */
async function handleConfirm() {
  const formRefVal = formRef.value
  if (!formRefVal) return
  try {
    await formRefVal.validate()
  } catch {
    ElMessage.warning('请填写完整的表单信息')
    return
  }
  submitting.value = true
  emit('confirm', {
    stockCode: props.stockCode,
    stockName: props.stockName || form.title,
    action: 'WATCH' as const,
    priority: form.priority,
    planDate: form.planDate,
    content: form.content,
    status: form.status,
    color: form.color,
    note: form.note,
  })
  submitting.value = false
  visible.value = false
}
</script>
