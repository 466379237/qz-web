<!--
 * DynamicRecordItem 单笔表单（聊天多笔确认卡内使用）
 * 基础字段（股票/方向/价格/数量/条件单类型）按后端 formSchema 渲染；
 * 一旦选了条件单，模式专属字段改由统一组件 ConditionOrderForm 渲染，
 * 并把结果打包成 triggerParams 写回当前 record，提交时直接落库。
-->
<template>
  <div class="dynamic-record-item">
    <div v-if="title || removable" class="dynamic-record-item__head">
      <span class="dynamic-record-item__title">{{ title }}</span>
      <el-button v-if="removable" link type="danger" size="small" @click="emit('remove')">删除</el-button>
    </div>
    <BaseForm
      ref="formRef"
      :fields="displayFields"
      :model="model"
      :rules="localRules"
      label-width="84px"
      :columns="1"
      size="small"
    />
    <ConditionOrderForm
      v-if="conditionMode"
      ref="conditionRef"
      embedded
      hide-info
      :mode="conditionMode"
      :stock-code="String(model.stockCode || '')"
      :stock-name="String(model.stockName || '')"
      :price="anchorPrice"
      :initial-values="conditionInitialValues"
      :hidden-fields="['qty']"
      @update:values="onConditionValues"
    />
    <p v-if="conditionMode" class="dynamic-record-item__rule-tip">
      {{ conditionMode === 'GRID'
        ? '网格交易持续循环执行，不设次数上限。'
        : '该条件单触发并完成一次后自动结束。' }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { FieldConfig } from '@/components/base/types'
import BaseForm from '@/components/base/BaseForm.vue'
import ConditionOrderForm from '@/components/condition-order/ConditionOrderForm.vue'
import type { ConditionMode } from '@/constants/conditionOrderSchema'
import { flatToChatRecord } from '@/utils/conditionOrderAdapters'

const props = defineProps<{
  fields: FieldConfig[]
  model: Record<string, any>
  index: number
  title?: string
  removable?: boolean
  rules?: FormRules
}>()

const emit = defineEmits<{ (e: 'remove'): void }>()

const formRef = ref<FormInstance>()
const conditionRef = ref<InstanceType<typeof ConditionOrderForm> | null>(null)

/** 确认卡基础字段；其余字段（含老 schema 的 40 个条件单字段）一律不在这里渲染 */
const BASIC_FIELD_KEYS = new Set([
  'stockCode', 'stockName', 'direction', 'openPrice', 'openQty', 'openTime', 'note', 'triggerMode',
])

/** 老确认卡的平铺条件单字段：清掉，避免原样提交到写节点 */
const LEGACY_CONDITION_KEYS = [
  'stepType', 'basePrice', 'riseStepValue', 'fallStepValue', 'lower', 'upper',
  'multipleOrder', 'buyQty', 'sellQty', 'buyPriceType', 'sellPriceType',
  'tpMode', 'tpPct', 'tpPrice', 'tpTrailing', 'tpTrailingPct',
  'slMode', 'slPct', 'slPrice', 'orderPriceType', 'tpOrderPrice', 'slOrderPrice',
  'monitorPrice', 'pullbackPct', 'bouncePct', 'priceMode',
  'validDays', 'repeatPolicy', 'maxFills',
  // 已下线的上涨卖出平铺字段
  'riseType', 'basis', 'targetPrice', 'gainPct',
  'triggerMonitorPrice', 'triggerPct', 'triggerTargetPrice',
]

const VALID_MODES = new Set<ConditionMode>(['GRID', 'TP_SL', 'PULLBACK_SELL', 'DIP_BUY'])

/** 已下线/未知模式不当作条件单渲染，让用户在下拉里重选 */
const conditionMode = computed<ConditionMode | ''>(() => {
  const mode = String(props.model?.triggerMode ?? '').trim()
  return VALID_MODES.has(mode as ConditionMode) ? (mode as ConditionMode) : ''
})

/** 统一组件按现价预填；聊天没有实时行情，用首腿价格（或老参数里的基准价）当锚点 */
const anchorPrice = computed(() => {
  const direct = Number(props.model?.openPrice)
  if (Number.isFinite(direct) && direct > 0) return direct
  const params = props.model?.triggerParams || {}
  const fallback = Number(
    params.basePrice ?? params.monitorPrice ?? props.model?.basePrice ?? props.model?.monitorPrice,
  )
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 0
})

/** 外部预填快照：只在模式切换/初始化时取一次，避免组件回写后又被自己的值覆盖 */
const conditionInitialValues = ref<Record<string, any>>({})

function snapshotInitialValues() {
  const source: Record<string, any> = {
    ...(props.model?.triggerParams && typeof props.model.triggerParams === 'object'
      ? props.model.triggerParams
      : {}),
  }
  for (const key of LEGACY_CONDITION_KEYS) {
    const value = props.model?.[key]
    if (value !== undefined && value !== null && value !== '' && source[key] === undefined) {
      source[key] = value
    }
  }
  conditionInitialValues.value = source
}

/** 老草稿归一：平铺字段收进 triggerParams；无效模式整个清掉 */
function normalizeLegacyModel() {
  const model = props.model || {}
  const mode = String(model.triggerMode ?? '').trim()
  if (mode && !VALID_MODES.has(mode as ConditionMode)) {
    delete model.triggerMode
    delete model.triggerParams
  }
  if (!model.triggerMode) {
    delete model.triggerParams
    for (const key of LEGACY_CONDITION_KEYS) delete model[key]
    return
  }
  if (!model.triggerParams || typeof model.triggerParams !== 'object') model.triggerParams = {}
  for (const key of LEGACY_CONDITION_KEYS) {
    const value = model[key]
    if (value === undefined || value === null || value === '') continue
    if (model.triggerParams[key] === undefined) model.triggerParams[key] = value
    delete model[key]
  }
}

normalizeLegacyModel()
snapshotInitialValues()

watch(conditionMode, (mode) => {
  // 用户主动切换模式：丢掉上一模式的预填快照，让统一组件按当前现价重算全部默认值
  conditionInitialValues.value = {}
  if (!mode) {
    delete props.model.triggerParams
    delete props.model.note
    for (const key of LEGACY_CONDITION_KEYS) delete props.model[key]
  }
})

const displayFields = computed(() => props.fields.filter((field) => BASIC_FIELD_KEYS.has(field.prop)))

/** 只保留基础字段的校验规则；老的条件单必填表随 40 个字段一起下线 */
const localRules = computed<FormRules>(() => {
  const allowed = new Set(displayFields.value.map((field) => field.prop))
  const rules: FormRules = {}
  for (const [key, rule] of Object.entries(props.rules || {})) {
    if (allowed.has(key)) rules[key] = rule
  }
  return rules
})

/** 统一组件的值 → 当前 record：只写 triggerMode/triggerParams/note，不污染基础字段 */
function syncConditionValues(flat?: Record<string, any>) {
  if (!conditionMode.value) return
  const values = flat || conditionRef.value?.flatValues()
  if (!values) return
  const payload = flatToChatRecord(values, {})
  props.model.triggerParams = payload.triggerParams
  if (payload.note) props.model.note = payload.note
  else delete props.model.note
  delete props.model.qty
  delete props.model.validDays
  for (const key of LEGACY_CONDITION_KEYS) delete props.model[key]
}

function onConditionValues(flat: Record<string, any>) {
  syncConditionValues(flat)
}

/** 供父组件逐笔校验：基础字段 + 条件单字段都过了才放行 */
async function validate() {
  await formRef.value?.validate()
  if (!conditionRef.value || !conditionMode.value) return
  const values = conditionRef.value.validate()
  if (!values) throw new Error('条件单参数校验失败')
  syncConditionValues(conditionRef.value.flatValues())
}

defineExpose({ validate })
</script>

<style scoped>
.dynamic-record-item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}
.dynamic-record-item__rule-tip {
  margin: 4px 0 0;
  padding-left: 84px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-secondary);
}
.dynamic-record-item__title {
  font-size: 12px;
  font-weight: 600;
  color: #b88230;
}
</style>
