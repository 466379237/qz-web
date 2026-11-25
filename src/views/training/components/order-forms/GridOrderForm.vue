<!--
 * 01 网格条件单表单（东方财富网格交易单字段口径）
 * 触发条件：涨跌类型 / 初始基准价 / 股价每涨(卖出) / 股价每跌(买入)
 * 委托设置：卖出委托价 / 买入委托价 / 卖出数量 / 买入数量 / 可用资金
-->
<template>
  <div class="order-form">
    <OrderFormSection title="触发条件" hint="达到条件后触发委托" tone="info">
      <div class="order-row">
        <span class="order-row__label">涨跌类型</span>
        <div class="order-row__control">
          <el-select v-model="form.stepType" :disabled="disabled" @change="handleStepTypeChange">
            <el-option v-for="opt in TRAINING_GRID_STEP_TYPES" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">初始基准价</span>
        <div class="order-row__control">
          <el-input v-if="form.stepType === 'dayPct'" :model-value="baseDisplay" disabled />
          <el-input-number
            v-else
            v-model="form.basePrice"
            :min="0"
            :step="0.01"
            :precision="digits"
            :controls="false"
            :disabled="disabled"
          />
          <span class="order-row__unit">元</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">股价每涨</span>
        <div class="order-row__control">
          <el-input-number
            v-model="form.riseStepValue"
            :min="stepMin"
            :max="stepMax"
            :step="form.stepType === 'price' ? minStep : 0.5"
            :precision="form.stepType === 'price' ? digits : 1"
            :disabled="disabled"
          />
          <span class="order-row__unit">{{ stepUnit }}</span>
          <span class="order-row__action order-row__action--sell">卖出</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">股价每跌</span>
        <div class="order-row__control">
          <el-input-number
            v-model="form.fallStepValue"
            :min="stepMin"
            :max="stepMax"
            :step="form.stepType === 'price' ? minStep : 0.5"
            :precision="form.stepType === 'price' ? digits : 1"
            :disabled="disabled"
          />
          <span class="order-row__unit">{{ stepUnit }}</span>
          <span class="order-row__action order-row__action--buy">买入</span>
        </div>
      </div>
      <p v-if="form.stepType === 'dayPct'" class="order-tip">按日涨跌幅：每天自动取上一交易日收盘价作为基准价。</p>
    </OrderFormSection>

    <OrderFormSection title="委托设置" hint="触发后按以下设置发起委托" tone="warning">
      <div class="order-row">
        <span class="order-row__label">卖出委托价</span>
        <div class="order-row__control">
          <el-select v-model="form.sellPriceType" :disabled="disabled">
            <el-option v-for="opt in TRAINING_ORDER_PRICE_TYPES" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">买入委托价</span>
        <div class="order-row__control">
          <el-select v-model="form.buyPriceType" :disabled="disabled">
            <el-option v-for="opt in TRAINING_ORDER_PRICE_TYPES" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </div>
      </div>
      <p class="order-tip">当无法取得对应报价时，将以即时现价报单。</p>
      <div class="order-row">
        <span class="order-row__label">卖出数量</span>
        <div class="order-row__control">
          <el-input-number v-model="form.sellQty" :min="100" :step="100" :disabled="disabled" />
          <span class="order-row__unit">股</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">买入数量</span>
        <div class="order-row__control">
          <el-input-number v-model="form.buyQty" :min="100" :step="100" :disabled="disabled" />
          <span class="order-row__unit">股</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">可用资金</span>
        <div class="order-row__control">
          <span class="order-row__value">¥{{ money(session.cash) }}</span>
        </div>
      </div>
    </OrderFormSection>

    <ValidPeriodField v-model="form.validDays" :start-date="session.cursorDate" :end-date="session.endDate" :disabled="disabled" />

    <div class="order-advanced">
      <el-collapse>
        <el-collapse-item title="高级设置" name="advanced">
          <div class="order-row">
            <span class="order-row__label">下边界</span>
            <div class="order-row__control">
              <el-input-number v-model="form.lower" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
              <span class="order-row__unit">元</span>
            </div>
          </div>
          <div class="order-row">
            <span class="order-row__label">上边界</span>
            <div class="order-row__control">
              <el-input-number v-model="form.upper" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
              <span class="order-row__unit">元</span>
            </div>
          </div>
          <div class="order-row">
            <span class="order-row__label">倍数委托</span>
            <div class="order-row__control">
              <el-switch v-model="form.multipleOrder" :disabled="disabled" />
              <span class="order-row__unit">价格一次跨越 n 格时按 n 倍股数委托</span>
            </div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <div class="order-advanced">
      <el-collapse>
        <el-collapse-item title="规则说明" name="help">
          <p v-for="item in TRAINING_GRID_HELP" :key="item.title" class="order-help__item">
            <strong>{{ item.title }}：</strong>{{ item.text }}
          </p>
        </el-collapse-item>
      </el-collapse>
    </div>

    <GridLevelPreview
      :anchor="previewAnchor"
      :step-type="form.stepType"
      :rise-step-value="form.riseStepValue"
      :fall-step-value="form.fallStepValue"
      :lower="form.lower"
      :upper="form.upper"
      :qty="form.buyQty"
      :digits="digits"
    />

    <div class="order-submit">
      <el-button type="primary" :disabled="disabled" @click="submit">提交创建</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import OrderFormSection from './OrderFormSection.vue'
import ValidPeriodField from './ValidPeriodField.vue'
import GridLevelPreview from './GridLevelPreview.vue'
import {
  TRAINING_GRID_HELP,
  TRAINING_GRID_STEP_PCT_RANGE,
  TRAINING_GRID_STEP_TYPES,
  TRAINING_ORDER_PRICE_TYPES,
} from '@/constants/training'
import { minGridStep, priceDigitsOf, roundByDigits } from '@/utils/trainingGrid'
import type {
  CreateTrainingOrderDto,
  TrainingGridStepType,
  TrainingOrderPriceType,
  TrainingSession,
} from '@/types'

defineOptions({ name: 'TrainingGridOrderForm' })

const props = defineProps<{
  session: TrainingSession
  price: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const digits = computed(() => priceDigitsOf(props.session.stockCode))
const minStep = computed(() => minGridStep(props.session.stockCode))

const form = reactive({
  stepType: 'pct' as TrainingGridStepType,
  basePrice: 0,
  riseStepValue: 3,
  fallStepValue: 3,
  lower: 0,
  upper: 0,
  buyQty: 100,
  sellQty: 100,
  buyPriceType: 'trigger' as TrainingOrderPriceType,
  sellPriceType: 'trigger' as TrainingOrderPriceType,
  multipleOrder: false,
  validDays: 5,
})

const baseDisplay = computed(() =>
  roundByDigits(Number(props.price) || 0, digits.value).toFixed(digits.value),
)

/** 预览锚点：dayPct 用当前收盘价，其余用用户填的基准价 */
const previewAnchor = computed(() =>
  form.stepType === 'dayPct' ? Number(props.price) || 0 : Number(form.basePrice) || 0,
)

const stepUnit = computed(() => (form.stepType === 'price' ? '元' : '%'))
const stepMin = computed(() => (form.stepType === 'price' ? minStep.value : TRAINING_GRID_STEP_PCT_RANGE.min))
const stepMax = computed(() => (form.stepType === 'price' ? undefined : TRAINING_GRID_STEP_PCT_RANGE.max))

function money(value: number): string {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 切换涨跌类型时重置步长默认值，避免「3 元」与「3%」混用 */
function handleStepTypeChange(): void {
  const price = Number(props.price) || 0
  const next = form.stepType === 'price'
    ? Math.max(minStep.value, roundByDigits(price * 0.03, digits.value))
    : 3
  form.riseStepValue = next
  form.fallStepValue = next
}

function reset(): void {
  const price = Number(props.price) || 0
  form.basePrice = Number(price.toFixed(digits.value))
  form.lower = Number((price * 0.88).toFixed(digits.value))
  form.upper = Number((price * 1.12).toFixed(digits.value))
  form.riseStepValue = form.stepType === 'price'
    ? Math.max(minStep.value, roundByDigits(price * 0.03, digits.value))
    : 3
  form.fallStepValue = form.riseStepValue
}

watch(() => props.price, reset, { immediate: true })

/** 校验规则与后端 buildOrderPayload 保持一致 */
function submit() {
  const base = form.stepType === 'dayPct'
    ? roundByDigits(Number(props.price) || 0, digits.value)
    : Number(form.basePrice)
  const lower = Number(form.lower)
  const upper = Number(form.upper)
  const rise = Number(form.riseStepValue)
  const fall = Number(form.fallStepValue)

  if (!(base > 0)) return ElMessage.warning('初始基准价必须大于 0')
  if (!(lower > 0) || !(upper > 0) || !(lower < base && base < upper)) {
    return ElMessage.warning('需满足：下边界 < 初始基准价 < 上边界')
  }
  for (const [value, label] of [[rise, '股价每涨'], [fall, '股价每跌']] as const) {
    if (form.stepType === 'price') {
      if (!(value >= minStep.value)) return ElMessage.warning(`${label}格距需 ≥ ${minStep.value} 元`)
    } else if (value < TRAINING_GRID_STEP_PCT_RANGE.min || value > TRAINING_GRID_STEP_PCT_RANGE.max) {
      return ElMessage.warning(`${label}幅度需在 ${TRAINING_GRID_STEP_PCT_RANGE.min}–${TRAINING_GRID_STEP_PCT_RANGE.max}% 之间`)
    }
  }
  for (const [value, label] of [[Number(form.buyQty), '买入数量'], [Number(form.sellQty), '卖出数量']] as const) {
    if (!(value > 0) || value % 100 !== 0) return ElMessage.warning(`${label}需为 100 股整数倍`)
  }

  emit('submit', {
    mode: 'grid',
    qty: Number(form.buyQty),
    validDays: form.validDays,
    params: {
      stepType: form.stepType,
      stepValue: rise,
      riseStepValue: rise,
      fallStepValue: fall,
      basePrice: base,
      lower,
      upper,
      multipleOrder: form.multipleOrder,
      buyQty: Number(form.buyQty),
      sellQty: Number(form.sellQty),
      buyPriceType: form.buyPriceType,
      sellPriceType: form.sellPriceType,
    },
  })
}
</script>
