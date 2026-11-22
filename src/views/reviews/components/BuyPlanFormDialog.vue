<!--
 * BuyPlanFormDialog 买入计划 / 条件单表单
 * 与 PlanFormDialog（周计划，action 固定 WATCH）完全独立，避免污染周计划语义。
 * 标的由当前复盘股票锁定；用户只填触发方式、触发价、数量、有效期与备注。
-->
<template>
  <EditDialog
    v-model="visible"
    title="添加买入计划"
    width="520px"
    :submitting="submitting"
    @confirm="handleConfirm"
  >
    <template #form>
      <el-form :model="form" :rules="rules" ref="formRef" label-width="92px" size="small">
        <el-form-item label="股票">
          <span class="buy-plan-form__stock">{{ stockName }} {{ stockCode }}</span>
        </el-form-item>

        <el-form-item label="触发方式" prop="triggerType">
          <el-radio-group v-model="form.triggerType">
            <el-radio-button value="PRICE_BELOW">低于触发价</el-radio-button>
            <el-radio-button value="PRICE_ABOVE">高于触发价</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="触发价" prop="triggerPrice">
              <el-input-number
                v-model="form.triggerPrice"
                :min="0"
                :precision="priceDigits"
                :step="priceStep"
                controls-position="right"
                style="width: 100%;"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计划数量" prop="planQty">
              <el-input-number
                v-model="form.planQty"
                :min="0"
                :step="qtyStep"
                controls-position="right"
                style="width: 100%;"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="有效交易日" prop="validTradingDays">
          <el-input-number v-model="form.validTradingDays" :min="1" :max="20" style="width: 140px;" />
          <span class="buy-plan-form__tip">从下一交易日起算</span>
        </el-form-item>

        <el-form-item label="备注">
          <el-input v-model="form.note" type="textarea" :rows="2" maxlength="200" show-word-limit placeholder="可选" />
        </el-form-item>

        <div class="buy-plan-form__hint">
          P0 只记录计划并按成交匹配，不判断盘中是否触发（行情源暂无当日高低价）。
        </div>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormRules } from 'element-plus'
import { EditDialog } from '@/components/base'
import type { BuyPlanTriggerType, CreateBuyPlanDto } from '@/types'

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode: string
  stockName: string
  securityType?: string
  planDate?: string
  reviewUuid?: string
  loading?: boolean
}>(), {
  securityType: 'STOCK',
  planDate: '',
  reviewUuid: '',
  loading: false,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [data: CreateBuyPlanDto]
}>()

const visible = ref(false)
const submitting = ref(false)
const formRef = ref()

const priceDigits = computed(() => (props.securityType === 'STOCK' ? 2 : 3))
const priceStep = computed(() => (props.securityType === 'STOCK' ? 0.01 : 0.001))
const qtyStep = computed(() => (props.securityType === 'STOCK' ? 100 : 1))

const form = reactive({
  triggerType: 'PRICE_BELOW' as BuyPlanTriggerType,
  triggerPrice: 0,
  planQty: 0,
  validTradingDays: 1,
  note: '',
})

const rules: FormRules = {
  triggerPrice: [{ required: true, message: '请填写触发价', trigger: 'blur' }],
  planQty: [{ required: true, message: '请填写计划数量', trigger: 'blur' }],
}

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) resetForm()
})
watch(visible, (v) => emit('update:modelValue', v))
watch(() => props.loading, (v) => { submitting.value = v })

function resetForm() {
  form.triggerType = 'PRICE_BELOW'
  form.triggerPrice = 0
  form.planQty = props.securityType === 'STOCK' ? 100 : 0
  form.validTradingDays = 1
  form.note = ''
  formRef.value?.clearValidate?.()
}

async function handleConfirm() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    ElMessage.warning('请填写完整的表单信息')
    return
  }
  if (!(Number(form.triggerPrice) > 0)) {
    ElMessage.warning('触发价必须大于 0')
    return
  }
  if (!(Number(form.planQty) > 0)) {
    ElMessage.warning('计划数量必须大于 0')
    return
  }
  if (props.securityType === 'STOCK' && form.planQty % 100 !== 0) {
    ElMessage.warning('股票计划数量必须为 100 的整数倍')
    return
  }

  emit('confirm', {
    stockCode: props.stockCode,
    stockName: props.stockName,
    securityType: props.securityType,
    planDate: props.planDate || undefined,
    validTradingDays: form.validTradingDays,
    triggerType: form.triggerType,
    triggerPrice: Number(form.triggerPrice),
    planQty: Number(form.planQty),
    note: form.note.trim() || null,
    reviewUuid: props.reviewUuid || null,
  })
  visible.value = false
}
</script>

<style scoped>
.buy-plan-form__stock {
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.buy-plan-form__tip {
  margin-left: 8px;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}

.buy-plan-form__hint {
  margin-top: 4px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-info, #909399);
  background: var(--fill-color-light, #f5f7fa);
  border-radius: 4px;
}
</style>
