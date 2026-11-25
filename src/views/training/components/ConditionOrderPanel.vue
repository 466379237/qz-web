<!--
 * 条件单面板：模式 tab + 动态表单
 * 布局与配色对齐东方财富条件单页：顶部现价/涨跌幅，触发条件浅蓝、委托设置浅粉
 * 各模式表单自行校验并构造 DTO，服务端仍会二次校验
-->
<template>
  <div class="order-panel">
    <div class="mode-tabs">
      <button
        v-for="item in TRAINING_MODES"
        :key="item.key"
        type="button"
        class="mode-tab"
        :class="{ 'mode-tab--active': mode === item.key }"
        @click="switchMode(item.key)"
      >
        {{ item.no }} {{ item.name }}
      </button>
    </div>

    <p class="mode-desc">{{ currentModeDesc }}</p>

    <div class="order-info">
      <span>现价 <span class="order-info__value">¥{{ priceText }}</span></span>
      <span>
        涨跌幅
        <span class="order-info__value" :class="changeClass">{{ changeText }}</span>
      </span>
    </div>

    <component
      :is="activeForm"
      :key="formKey"
      :session="session"
      :price="price"
      :disabled="disabled"
      @submit="emit('submit', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import GridOrderForm from './order-forms/GridOrderForm.vue'
import TpSlOrderForm from './order-forms/TpSlOrderForm.vue'
import PullbackSellOrderForm from './order-forms/PullbackSellOrderForm.vue'
import DipBuyOrderForm from './order-forms/DipBuyOrderForm.vue'
import RiseSellOrderForm from './order-forms/RiseSellOrderForm.vue'
import { TRAINING_MODES } from '@/constants/training'
import { priceDigitsOf } from '@/utils/trainingGrid'
import './order-forms/orderForm.css'
import type { CreateTrainingOrderDto, TrainingMode, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingOrderPanel' })

const props = defineProps<{
  session: TrainingSession
  price: number
  /** 前一交易日收盘价，用于计算涨跌幅 */
  prevClose?: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const FORM_COMPONENTS = {
  grid: GridOrderForm,
  tp_sl: TpSlOrderForm,
  pullback_sell: PullbackSellOrderForm,
  dip_buy: DipBuyOrderForm,
  rise_sell: RiseSellOrderForm,
} as const

const mode = ref<TrainingMode>('grid')
/** 递增后强制重挂载表单，实现提交成功后的默认值重置 */
const formKey = ref(0)

const activeForm = computed(() => FORM_COMPONENTS[mode.value])
const currentModeDesc = computed(
  () => TRAINING_MODES.find((item) => item.key === mode.value)?.desc || '',
)

const digits = computed(() => priceDigitsOf(props.session.stockCode))
const priceText = computed(() => (Number(props.price) || 0).toFixed(digits.value))
const changePct = computed(() => {
  const prev = Number(props.prevClose)
  if (!(prev > 0)) return 0
  return ((Number(props.price) || 0) / prev - 1) * 100
})
const changeText = computed(() => {
  const value = changePct.value
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
})
const changeClass = computed(() => (changePct.value > 0
  ? 'order-info__rise'
  : changePct.value < 0 ? 'order-info__fall' : ''))

function switchMode(next: TrainingMode): void {
  mode.value = next
  formKey.value += 1
}

function reset(): void {
  formKey.value += 1
}

defineExpose({ reset })
</script>

<style scoped>
.order-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mode-tabs {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
}
.mode-tab {
  padding: 5px 2px;
  font-size: 11px;
  color: var(--text-secondary);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.mode-tab--active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
  font-weight: 600;
}
.mode-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-secondary);
}
</style>
