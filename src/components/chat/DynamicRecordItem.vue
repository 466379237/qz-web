<!--
 * DynamicRecordItem 单笔表单（聊天多笔确认卡内使用）
 * 为什么拆出来：多笔确认卡每笔字段完全相同，抽成子组件后 BaseForm 的校验状态互相独立，
 * 父组件只需按顺序收集每笔的 validate 结果。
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
    <p v-if="model.triggerMode" class="dynamic-record-item__rule-tip">
      {{ model.triggerMode === 'GRID' ? '网格交易持续循环执行，不设次数上限。' : '该条件单触发并完成一次后自动结束。' }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import type { FieldConfig } from '@/components/base/types'
import BaseForm from '@/components/base/BaseForm.vue'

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

/** 条件单字段规则：modes 命中模式才显示；visible 处理模式内的二级条件 */
interface TriggerFieldRule {
  modes: string[]
  visible?: (model: Record<string, any>) => boolean
}

const FIELD_RULES: Record<string, TriggerFieldRule> = {
  // 网格
  stepType: { modes: ['GRID'] },
  basePrice: {
    modes: ['GRID', 'TP_SL'],
    visible: (model) => model.triggerMode === 'TP_SL' || model.stepType !== 'dayPct',
  },
  riseStepValue: { modes: ['GRID'] },
  fallStepValue: { modes: ['GRID'] },
  lower: { modes: ['GRID'] },
  upper: { modes: ['GRID'] },
  multipleOrder: { modes: ['GRID'] },
  buyQty: { modes: ['GRID'] },
  sellQty: { modes: ['GRID'] },
  buyPriceType: { modes: ['GRID'] },
  sellPriceType: { modes: ['GRID'] },
  // 止盈止损
  tpMode: { modes: ['TP_SL'] },
  tpPct: { modes: ['TP_SL'], visible: (model) => model.tpMode !== 'price' },
  tpPrice: { modes: ['TP_SL'], visible: (model) => model.tpMode === 'price' },
  tpTrailing: { modes: ['TP_SL'], visible: (model) => model.tpMode !== 'price' },
  tpTrailingPct: {
    modes: ['TP_SL'],
    visible: (model) => model.tpMode !== 'price' && model.tpTrailing === true,
  },
  slMode: { modes: ['TP_SL'] },
  slPct: { modes: ['TP_SL'], visible: (model) => model.slMode !== 'price' },
  slPrice: { modes: ['TP_SL'], visible: (model) => model.slMode === 'price' },
  orderPriceType: { modes: ['TP_SL'] },
  tpOrderPrice: { modes: ['TP_SL'], visible: (model) => model.orderPriceType === 'custom' },
  slOrderPrice: { modes: ['TP_SL'], visible: (model) => model.orderPriceType === 'custom' },
  // 回落卖出 / 反弹买入
  monitorPrice: { modes: ['DIP_BUY', 'PULLBACK_SELL'] },
  pullbackPct: { modes: ['PULLBACK_SELL'] },
  bouncePct: { modes: ['DIP_BUY'] },
  priceMode: { modes: ['DIP_BUY', 'PULLBACK_SELL'] },
  // 上涨卖出
  riseType: { modes: ['RISE_SELL'] },
  basis: { modes: ['RISE_SELL'] },
  targetPrice: { modes: ['RISE_SELL'], visible: (model) => model.riseType !== 'gain' },
  gainPct: { modes: ['RISE_SELL'], visible: (model) => model.riseType === 'gain' },
}

/** 选了条件单后才显示的有效期（触发次数由执行规则固定，不再让用户选择） */
const COMMON_CONDITION_KEYS = ['validDays']

/** 执行规则固定的字段：网格不限次数，其余单次执行，前端只展示不提交 */
const FIXED_RULE_KEYS = ['repeatPolicy', 'maxFills']

/** 各模式下的必填条件字段（隐藏字段不加必填，避免阻塞提交） */
const REQUIRED_BY_MODE: Record<string, string[]> = {
  GRID: [
    'stepType', 'basePrice', 'riseStepValue', 'fallStepValue', 'lower', 'upper',
    'buyQty', 'sellQty', 'buyPriceType', 'sellPriceType',
  ],
  TP_SL: ['basePrice', 'tpMode', 'slMode'],
  DIP_BUY: ['monitorPrice', 'bouncePct', 'priceMode'],
  PULLBACK_SELL: ['monitorPrice', 'pullbackPct', 'priceMode'],
  RISE_SELL: ['riseType', 'basis', 'targetPrice'],
}

/** 按当前条件单模式给字段补 visible / disabled */
const displayFields = computed(() => {
  const model = props.model || {}
  const mode = String(model.triggerMode ?? '')
  return props.fields.map((field) => {
    const rule = FIELD_RULES[field.prop]
    if (rule) {
      const visible = Boolean(mode)
        && rule.modes.includes(mode)
        && (rule.visible ? rule.visible(model) : true)
      return { ...field, visible }
    }
    if (FIXED_RULE_KEYS.includes(field.prop)) {
      // 规则：仅网格循环执行且不设次数上限，其余模式单次执行，统一隐藏配置项
      return { ...field, visible: false }
    }
    if (COMMON_CONDITION_KEYS.includes(field.prop)) {
      return { ...field, visible: Boolean(mode) }
    }
    return field
  })
})

/** 条件单字段是否为当前模式的必填项（含二级条件） */
function isConditionRequired(prop: string): boolean {
  const model = props.model || {}
  const mode = String(model.triggerMode ?? '')
  if (!mode) return false
  if (prop === 'gainPct') return mode === 'RISE_SELL' && model.riseType === 'gain'
  if (prop === 'targetPrice' && mode === 'RISE_SELL' && model.riseType === 'gain') return false
  if (prop === 'basePrice' && mode === 'GRID' && model.stepType === 'dayPct') return false
  return (REQUIRED_BY_MODE[mode] || []).includes(prop)
}

/** 合并父级校验规则 + 条件单动态必填（只作用于可见字段） */
const localRules = computed<FormRules>(() => {
  const rules: FormRules = { ...(props.rules || {}) }
  for (const field of displayFields.value) {
    if (field.visible === false) continue
    if (!isConditionRequired(field.prop)) continue
    rules[field.prop] = [
      { required: true, message: `请填写${field.label}`, trigger: ['blur', 'change'] },
    ]
  }
  return rules
})

/** 切换条件单模式/二级选项后清掉不再适用的旧值，避免提交脏参数 */
watch(
  () => [
    props.model?.triggerMode,
    props.model?.stepType,
    props.model?.tpMode,
    props.model?.slMode,
    props.model?.tpTrailing,
    props.model?.orderPriceType,
    props.model?.riseType,
  ].join('|'),
  () => {
    const visibleProps = new Set(
      displayFields.value.filter((field) => field.visible !== false).map((field) => field.prop),
    )
    for (const prop of Object.keys(FIELD_RULES)) {
      if (!visibleProps.has(prop)) props.model[prop] = undefined
    }
  },
)

/** 供父组件逐笔校验：失败会 reject，由父组件展开并终止提交 */
function validate() {
  return formRef.value?.validate()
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
