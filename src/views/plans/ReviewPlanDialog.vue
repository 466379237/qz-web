<!--
 * ReviewPlanDialog 计划复盘弹窗
 * 用于对已执行的计划进行复盘，记录实际成交价、是否达到目标、复盘备注
-->
<template>
  <EditDialog
    v-model="visible"
    title="计划复盘"
    width="480px"
    submit-text="保存复盘"
    :submitting="submitting"
    @confirm="handleConfirm"
  >
    <template #form>
      <el-form
        v-if="plan"
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
      >
        <!-- 计划信息展示 -->
        <el-descriptions :column="1" border size="small" style="margin-bottom: 20px;">
          <el-descriptions-item label="股票">
            {{ plan.stockName }} ({{ plan.stockCode }})
          </el-descriptions-item>
          <el-descriptions-item label="操作方向">
            <el-tag :type="actionTagType" size="small">{{ actionLabel }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item v-if="plan.targetPrice" label="目标价格">
            ¥{{ plan.targetPrice?.toFixed(3) }}
          </el-descriptions-item>
        </el-descriptions>

        <!-- 复盘表单 -->
        <el-form-item label="是否达到目标" prop="targetReached">
          <el-radio-group v-model="form.targetReached">
            <el-radio :value="true">
              <el-text type="success">已达到</el-text>
            </el-radio>
            <el-radio :value="false">
              <el-text type="danger">未达到</el-text>
            </el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="实际成交价" prop="actualPrice">
          <el-input-number
            v-model="form.actualPrice"
            :min="0"
            :precision="3"
            :step="0.01"
            placeholder="实际成交价格"
            style="width: 200px;"
          />
          <span style="margin-left: 8px; color: var(--text-secondary); font-size: 12px;">选填</span>
        </el-form-item>

        <el-form-item label="复盘备注" prop="reviewNote">
          <el-input
            v-model="form.reviewNote"
            type="textarea"
            :rows="4"
            placeholder="记录本次计划执行的复盘心得、经验教训..."
          />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, reactive, watch, computed } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { WeeklyPlan, ReviewPlanDto } from '@/types'
import { EditDialog } from '@/components/base'

const props = defineProps<{
  modelValue: boolean
  plan?: WeeklyPlan | null
}>()

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [planId: number, data: ReviewPlanDto]
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const visible = ref(false)

watch(() => props.modelValue, (v) => {
  visible.value = v
})

watch(visible, (v) => {
  emit('update:modelValue', v)
  if (v && props.plan) {
    form.targetReached = props.plan.targetReached ?? true
    form.actualPrice = props.plan.actualPrice ?? 0
    form.reviewNote = props.plan.reviewNote ?? ''
  }
})

const form = reactive({
  targetReached: true,
  actualPrice: 0,
  reviewNote: '',
})

const rules: FormRules = {
  targetReached: [{ required: true, message: '请选择是否达到目标', trigger: 'change' }],
}

const actionLabel = computed(() => {
  if (!props.plan) return ''
  const map: Record<string, string> = { BUY: '买入', SELL: '卖出', WATCH: '关注' }
  return map[props.plan.action] || props.plan.action
})

const actionTagType = computed(() => {
  if (!props.plan) return 'info'
  const map: Record<string, string> = { BUY: 'danger', SELL: 'success', WATCH: '' }
  return map[props.plan.action] || 'info'
})

/** 确认提交 - 由 EditDialog 的 @confirm 触发 */
async function handleConfirm() {
  if (!formRef.value || !props.plan) return
  await formRef.value.validate(async (valid) => {
    if (valid && props.plan) {
      submitting.value = true
      try {
        emit('confirm', props.plan.id, {
          targetReached: form.targetReached,
          actualPrice: form.actualPrice > 0 ? form.actualPrice : undefined,
          reviewNote: form.reviewNote || undefined,
        })
        visible.value = false
      } finally {
        submitting.value = false
      }
    }
  })
}
</script>
