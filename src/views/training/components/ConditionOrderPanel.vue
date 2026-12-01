<!--
 * 条件单面板：模式 tab + 统一表单
 * 训练场景只保留模式选择、现价/涨跌幅、网格预览与规则说明；
 * 字段、默认值与校验全部交给 ConditionOrderForm，提交 DTO 由 toTrainingDto 转换。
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

    <ConditionOrderForm
      ref="formRef"
      :key="formKey"
      :mode="conditionMode"
      :stock-code="session.stockCode"
      :stock-name="session.stockName"
      :price="price"
      :disabled="disabled"
      hide-submit
      hide-mode-switch
      hide-info
      @update:mode="handleConditionModeChange"
    >
      <template v-if="conditionMode === 'GRID'" #preview="{ form }">
        <div class="order-cash">
          <span>可用资金</span>
          <strong>¥{{ money(session.cash) }}</strong>
        </div>
        <GridLevelPreview
          :anchor="form.stepType === 'dayPct' ? price : Number(form.basePrice) || 0"
          :step-type="form.stepType"
          :rise-step-value="Number(form.riseStepValue) || 0"
          :fall-step-value="Number(form.fallStepValue) || 0"
          :lower="Number(form.lower) || 0"
          :upper="Number(form.upper) || 0"
          :qty="Number(form.buyQty) || 0"
          :digits="digits"
        />
        <div class="order-advanced">
          <el-collapse>
            <el-collapse-item title="规则说明" name="help">
              <p v-for="item in TRAINING_GRID_HELP" :key="item.title" class="order-help__item">
                <strong>{{ item.title }}：</strong>{{ item.text }}
              </p>
            </el-collapse-item>
          </el-collapse>
        </div>
      </template>
    </ConditionOrderForm>

    <div class="order-submit">
      <el-button type="primary" :disabled="disabled" @click="submit">提交创建</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ConditionOrderForm from '@/components/condition-order/ConditionOrderForm.vue'
import GridLevelPreview from './order-forms/GridLevelPreview.vue'
import { TRAINING_GRID_HELP, TRAINING_MODES } from '@/constants/training'
import type { ConditionMode } from '@/constants/conditionOrderSchema'
import { CONDITION_MODE_TO_TRAINING, toTrainingDto } from '@/utils/conditionOrderAdapters'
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

/** 训练小写模式 → 统一大写模式 */
const CONDITION_MODE_OF: Record<TrainingMode, ConditionMode> = {
  grid: 'GRID',
  tp_sl: 'TP_SL',
  pullback_sell: 'PULLBACK_SELL',
  dip_buy: 'DIP_BUY',
}

const mode = ref<TrainingMode>('grid')
/** 递增后强制重挂载表单，实现提交成功后的默认值重置 */
const formKey = ref(0)
const formRef = ref<InstanceType<typeof ConditionOrderForm> | null>(null)

const conditionMode = computed(() => CONDITION_MODE_OF[mode.value])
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

function money(value: number): string {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function switchMode(next: TrainingMode): void {
  mode.value = next
}

/** 统一表单内切换模式时反向同步训练 tab */
function handleConditionModeChange(next: ConditionMode): void {
  mode.value = CONDITION_MODE_TO_TRAINING[next]
}

function submit(): void {
  const values = formRef.value?.validate()
  if (!values) return
  emit('submit', toTrainingDto(values))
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
  grid-template-columns: repeat(4, 1fr);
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
.order-cash {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0 2px;
  font-size: 12px;
  color: var(--text-secondary);
}
.order-cash strong {
  font-family: var(--font-mono, monospace);
  color: var(--text-primary);
}
.order-advanced {
  margin-top: 4px;
}
</style>
