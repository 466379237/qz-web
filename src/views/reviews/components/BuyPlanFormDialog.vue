<!--
 * BuyPlanFormDialog 交易记录 / 条件单录入弹窗
 * 与 PlanFormDialog（周计划，action 固定 WATCH）完全独立，避免污染周计划语义。
 * 标的由当前复盘股票锁定；条件单类型与参数由 ConditionOrderTypeForm 收集并校验。
-->
<template>
  <EditDialog
    v-model="visible"
    title="添加条件单"
    width="560px"
    :submitting="submitting"
    @confirm="handleConfirm"
  >
    <template #form>
      <div class="buy-plan-form__stock">{{ stockName }} {{ stockCode }}</div>
      <ConditionOrderTypeForm ref="typeFormRef" :stock-code="stockCode" />
      <div class="buy-plan-form__hint">
        只记录计划并按成交匹配，不判断盘中是否触发（行情源暂无当日高低价）。
      </div>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { EditDialog } from '@/components/base'
import ConditionOrderTypeForm from './ConditionOrderTypeForm.vue'
import type { ConditionOrderDraft } from '../composables/useConditionOrders'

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
  confirm: [draft: ConditionOrderDraft]
}>()

const visible = ref(false)
const submitting = ref(false)
const typeFormRef = ref<InstanceType<typeof ConditionOrderTypeForm> | null>(null)

/** 打开时重置表单避免上次残留；关闭时同步 v-model */
watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) typeFormRef.value?.reset()
})
watch(visible, (v) => emit('update:modelValue', v))
watch(() => props.loading, (v) => { submitting.value = v })

function handleConfirm() {
  const draft = typeFormRef.value?.validate()
  // 校验失败时子表单已给出提示，这里不重复提示也不关闭弹窗
  if (!draft) return
  emit('confirm', draft)
  visible.value = false
}
</script>

<style scoped>
.buy-plan-form__stock {
  margin-bottom: 8px;
  font-weight: 600;
  color: var(--text-primary, #303133);
}

.buy-plan-form__hint {
  margin-top: 8px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-info, #909399);
  background: var(--fill-color-light, #f5f7fa);
  border-radius: 4px;
}
</style>
