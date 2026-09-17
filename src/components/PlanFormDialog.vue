<!--
 * PlanFormDialog 计划/备忘表单弹窗
 * 「计划」模式：优先级、计划日期（单日/日期范围）、标题、事件内容、状态、颜色、备注
 *             数据提交至 weeklyPlans API（写入 weekly_plans 表）
 * 「备忘」模式：无固定日期留存记录（用于「不确定什么时候操作」），提交至 memos API（memos 表）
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
        <!-- 类型：计划（默认）/ 备忘（无日期留存） -->
        <el-form-item label="类型">
          <el-radio-group v-model="dialogType">
            <el-radio-button value="plan">计划</el-radio-button>
            <el-radio-button value="memo">备忘</el-radio-button>
          </el-radio-group>
        </el-form-item>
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
          <el-col :span="8" v-if="dialogType === 'plan'">
            <el-form-item label="状态" prop="status">
              <el-select v-model="form.status" style="width: 100%;">
                <el-option label="待办" value="todo" />
                <el-option label="已完成" value="done" />
                <el-option label="已取消" value="cancelled" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8" v-if="dialogType === 'plan'">
            <el-form-item label="颜色" prop="color">
              <el-color-picker v-model="form.color" show-alpha />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item v-if="dialogType === 'plan'" label="计划日期" prop="planDate">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            style="width: 100%;"
            @change="handleDateRangeChange"
          />
        </el-form-item>
        <el-form-item label="标题" prop="title">
          <el-input v-model="form.title" :placeholder="dialogType === 'plan' ? '计划标题（可选，默认取股票名）' : '备忘标题（可选）'" maxlength="50" />
        </el-form-item>
        <el-form-item label="内容" prop="content">
          <el-input v-model="form.content" type="textarea" :rows="3" :placeholder="dialogType === 'plan' ? '计划详细内容' : '备忘内容（例如需关注的买入/卖出条件或待确认事项）'" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
/**
 * PlanFormDialog 计划/备忘表单弹窗
 * @prop modelValue - 是否显示（v-model）
 * @prop stockCode - 股票代码（可选，留空表示「无具体股票」计划）
 * @prop stockName - 股票名称（用于自动填充标题）
 * @prop defaultDate - 默认计划日期（如个人复盘传入下一个工作日）
 * @emit confirm - 确认回调，返回周计划表单数据（含 planEndDate，多天计划时非空）
 * @emit memo - 「备忘」模式确认，返回 { title, content, priority, stockCode, stockName }
 */
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormRules } from 'element-plus'
import type { WeeklyPlanDto } from '@/types'
import { EditDialog } from '@/components/base'

/** 「备忘」确认载荷 */
export interface MemoFormPayload {
  title: string
  content: string
  priority: 1 | 2 | 3
  stockCode: string
  stockName: string
}

const props = withDefaults(defineProps<{
  modelValue: boolean
  /** 股票代码：可选，留空表示「无具体股票」计划 */
  stockCode?: string
  /** 当前股票名称，用于自动填充标题 */
  stockName?: string
  /** 默认计划日期（如个人复盘传入下一个工作日） */
  defaultDate?: string
  /** 默认计划内容（如个人复盘传入复盘笔记中的【明天计划】段落），打开弹窗时预填 */
  defaultContent?: string
  /** 提交中状态（由父组件控制） */
  loading?: boolean
}>(), {
  stockCode: '',
  stockName: '',
  defaultDate: '',
  defaultContent: '',
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: WeeklyPlanDto]
  memo: [data: MemoFormPayload]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()

/** 弹窗类型：plan 计划（默认）/ memo 备忘 */
const dialogType = ref<'plan' | 'memo'>('plan')

/** 日期范围选择 */
const dateRange = ref<[string, string] | null>(null)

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
  /** 多天计划结束日期（含），与 planDate 同时传表示日期范围 */
  planEndDate: '' as string,
  title: '',
  content: '',
  status: 'todo' as string,
  color: '#409eff',
})

/** 校验规则：标题均可选。计划模式校验日期+内容；备忘模式隐藏日期项（不渲染即不触发校验），仅校验内容 */
const rules: FormRules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  content: [{ required: true, message: '请输入内容', trigger: 'blur' }],
}

/** 获取本地当天日期字符串（YYYY-MM-DD） */
function formatToday(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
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

/** 重置表单：默认切回「计划」模式 */
function resetForm() {
  dialogType.value = 'plan'
  form.priority = 2
  // 优先使用父组件传入的默认日期（如个人复盘的下一个工作日），否则用当天
  const defaultDay = props.defaultDate || formatToday()
  form.planDate = defaultDay
  form.planEndDate = defaultDay
  form.title = props.stockName || ''
  // 预填默认计划内容（如复盘笔记【明天计划】段落），用户可在此基础上修改
  form.content = props.defaultContent || ''
  form.status = 'todo'
  form.color = '#409eff'
  dateRange.value = [defaultDay, defaultDay]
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
  if (dialogType.value === 'memo') {
    // 备忘模式：无日期，提交到 memos API
    emit('memo', {
      title: form.title.trim(),
      content: form.content.trim(),
      priority: form.priority,
      stockCode: props.stockCode || '',
      stockName: (props.stockName || form.title || '').trim(),
    })
    submitting.value = false
    visible.value = false
    return
  }
  emit('confirm', {
    stockCode: props.stockCode || '',
    stockName: props.stockName || form.title || '',
    action: 'WATCH' as const,
    priority: form.priority,
    planDate: form.planDate,
    planEndDate: form.planEndDate || undefined,
    content: form.content,
    status: form.status,
    color: form.color,
  })
  submitting.value = false
  visible.value = false
}
</script>

<style scoped>
</style>
