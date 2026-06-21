<!--
 * WeeklyPlanDialog 周计划编辑弹窗
 * 所属周次默认当前周
-->
<template>
  <el-dialog v-model="visible" :title="isEdit ? '编辑周计划' : '新建周计划'" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="股票代码" prop="stockCode">
        <el-input v-model="form.stockCode" placeholder="6位股票代码" maxlength="6" />
      </el-form-item>
      <el-form-item label="股票名称" prop="stockName">
        <el-input v-model="form.stockName" placeholder="股票名称" />
      </el-form-item>
      <el-form-item label="操作方向" prop="action">
        <el-select v-model="form.action" style="width: 100%;">
          <el-option label="买入" value="BUY" />
          <el-option label="卖出" value="SELL" />
          <el-option label="观望" value="WATCH" />
        </el-select>
      </el-form-item>
      <el-form-item label="目标价格">
        <el-input-number v-model="form.targetPrice" :min="0" :precision="3" :step="0.01" style="width: 100%;" />
      </el-form-item>
      <el-form-item label="所属周" prop="weekYear">
        <div style="display: flex; gap: 8px;">
          <el-input-number v-model="form.weekYear" :min="2026" :max="2030" style="width: 120px;" />
          <span style="line-height: 32px;">年第</span>
          <el-input-number v-model="form.weekNumber" :min="1" :max="53" style="width: 100px;" />
          <span style="line-height: 32px;">周</span>
        </div>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.note" type="textarea" :rows="2" placeholder="计划备注" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { WeeklyPlan, WeeklyPlanDto } from '@/types'
import { getCurrentWeekNumber } from '@/utils/format'

const props = defineProps<{
  modelValue: boolean
  plan?: WeeklyPlan | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: WeeklyPlanDto]
}>()

const visible = ref(false)
const isEdit = ref(false)
const submitting = ref(false)
const formRef = ref<FormInstance>()
const currentWeek = getCurrentWeekNumber()

const form = reactive({
  stockCode: '', stockName: '', action: 'BUY' as 'BUY' | 'SELL' | 'WATCH',
  targetPrice: 0, weekYear: currentWeek.weekYear, weekNumber: currentWeek.weekNumber, note: '',
})

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) {
    isEdit.value = !!props.plan
    if (props.plan) {
      form.stockCode = props.plan.stockCode
      form.stockName = props.plan.stockName
      form.action = props.plan.action
      form.targetPrice = props.plan.targetPrice || 0
      form.weekYear = props.plan.weekYear
      form.weekNumber = props.plan.weekNumber
      form.note = props.plan.note || ''
    } else {
      form.stockCode = ''
      form.stockName = ''
      form.action = 'BUY'
      form.targetPrice = 0
      form.weekYear = currentWeek.weekYear
      form.weekNumber = currentWeek.weekNumber
      form.note = ''
    }
  }
})

const rules: FormRules = {
  stockCode: [{ required: true, message: '请输入股票代码', trigger: 'blur' }],
  stockName: [{ required: true, message: '请输入股票名称', trigger: 'blur' }],
  action: [{ required: true, message: '请选择操作方向', trigger: 'change' }],
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    emit('confirm', {
      stockCode: form.stockCode.padStart(6, '0'),
      stockName: form.stockName,
      action: form.action,
      targetPrice: form.targetPrice > 0 ? form.targetPrice : undefined,
      weekYear: form.weekYear,
      weekNumber: form.weekNumber,
      note: form.note || undefined,
    })
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>
