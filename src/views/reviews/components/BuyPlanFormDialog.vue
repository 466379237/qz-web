<!--
 * BuyPlanFormDialog 交易记录 / 条件单录入弹窗
 * 与 PlanFormDialog（周计划，action 固定 WATCH）完全独立，避免污染周计划语义。
 * 标的由当前复盘股票锁定；条件单表单复用全局统一组件 ConditionOrderForm，
 * 校验通过后用 toReviewDraft 转成复盘落库草稿，本弹窗不再自己维护字段口径。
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
      <div class="buy-plan-form__wrap">
        <!-- 快捷填充：复用「条件交易」里的一键填充条，target=emit 只填本弹框，不改复盘表单 -->
        <!-- 网格交易不进条件单口径（没有定量、不计做T数），所以这里不挂网格推荐条，模式也被 allowedModes 挡掉 -->
        <StopLossQuickBar v-if="mode === 'TP_SL'" target="emit" @fill="handleQuickTpSl" />
        <ConditionOrderForm
          ref="typeFormRef"
          v-model:mode="mode"
          :stock-code="stockCode"
          :stock-name="stockName"
          :price="price"
          :initial-values="quickValues"
          :allowed-modes="REVIEW_CONDITION_MODES"
          hide-submit
        />
      </div>
      <div class="buy-plan-form__hint">
        只记录计划并按成交匹配，不判断盘中是否触发（行情源暂无当日高低价）。
      </div>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { EditDialog } from '@/components/base'
import ConditionOrderForm from '@/components/condition-order/ConditionOrderForm.vue'
import StopLossQuickBar from './StopLossQuickBar.vue'
import type { ConditionMode } from '@/constants/conditionOrderSchema'
import { toReviewDraft } from '@/utils/conditionOrderAdapters'
import type { ConditionOrderDraft } from '../composables/useConditionOrders'

/** 复盘条件单可建的模式：不含网格交易（网格没有定量、不计做T数，不进条件单列表） */
const REVIEW_CONDITION_MODES: ConditionMode[] = ['TP_SL', 'PULLBACK_SELL', 'DIP_BUY']

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode: string
  stockName: string
  securityType?: string
  planDate?: string
  reviewUuid?: string
  loading?: boolean
  /** 现价：统一表单所有价格默认值按它预填 */
  price?: number
}>(), {
  securityType: 'STOCK',
  planDate: '',
  reviewUuid: '',
  loading: false,
  price: 0,
})

const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  confirm: [draft: ConditionOrderDraft]
}>()

const visible = ref(false)
const submitting = ref(false)
const mode = ref<ConditionMode>('DIP_BUY')
const typeFormRef = ref<InstanceType<typeof ConditionOrderForm> | null>(null)

/**
 * 快捷填充值 → ConditionOrderForm 的 initialValues
 *
 * 弹框里点「止损一键填充」时，不写复盘表单（那会改用户已保存的配置），
 * 只把推荐值喂给当前这张条件单，改完随「确定」一起落库。
 * （网格推荐条已下线：网格不进条件单口径）
 */
const quickValues = ref<Record<string, any>>({})

function handleQuickTpSl(payload: any) {
  quickValues.value = {
    ...quickValues.value,
    slPrice: Number(payload?.price) || 0,
    qty: Number(payload?.qty) || 0,
  }
}

// 每次打开弹框清空上次的快捷值，避免串到别的股票/别的条件单
watch(() => props.modelValue, (open) => {
  if (open) quickValues.value = {}
})

/** 打开时回到默认模式并重置字段，避免上次残留；关闭时同步 v-model */
watch(() => props.modelValue, async (v) => {
  visible.value = v
  if (!v) return
  mode.value = 'DIP_BUY'
  await nextTick()
  typeFormRef.value?.reset()
})
watch(visible, (v) => emit('update:modelValue', v))
watch(() => props.loading, (v) => { submitting.value = v })

function handleConfirm() {
  // 校验失败时子表单已给出提示，这里不重复提示也不关闭弹窗
  const values = typeFormRef.value?.validate()
  if (!values) return
  emit('confirm', toReviewDraft(values) as ConditionOrderDraft)
  visible.value = false
}
</script>

<style scoped>
/* 统一表单字段较多，弹窗内限高滚动，保证底部 hint 与确认按钮始终可见 */
.buy-plan-form__wrap {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 4px;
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
