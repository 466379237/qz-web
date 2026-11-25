<!--
 * 02 止盈止损表单（东方财富止盈止损单字段口径）
 * 触发条件：基准价 / 止盈(价格或涨幅，可开回落卖出) / 止损(价格或跌幅)
 * 委托设置：委托价方式（触发价/自定义）+ 止盈/止损委托价 / 委托数量
-->
<template>
  <div class="order-form">
    <OrderFormSection title="触发条件" hint="达到条件后触发委托" tone="info">
      <div class="order-row">
        <span class="order-row__label">基准价</span>
        <div class="order-row__control">
          <el-input-number v-model="form.basePrice" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
          <span class="order-row__unit">元</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">止盈</span>
        <div class="order-row__control">
          <el-select v-model="form.tpMode" class="order-row__mode" :disabled="disabled">
            <el-option label="涨幅%" value="pct" />
            <el-option label="价格" value="price" />
          </el-select>
          <el-input-number
            v-if="form.tpMode === 'pct'"
            v-model="form.tpPct"
            :min="0"
            :max="100"
            :step="0.5"
            :disabled="disabled"
          />
          <el-input-number
            v-else
            v-model="form.tpPrice"
            :min="0"
            :step="0.01"
            :precision="digits"
            :controls="false"
            :disabled="disabled"
          />
          <span class="order-row__unit">{{ form.tpMode === 'pct' ? '%' : '元' }}</span>
          <el-switch v-if="form.tpMode === 'pct'" v-model="form.tpTrailing" :disabled="disabled" />
          <span v-if="form.tpMode === 'pct'" class="order-row__unit">回落卖出</span>
        </div>
      </div>
      <!-- 回落幅度独立于止盈涨幅：止盈线先由涨幅换算，成交后才按回落幅度跟踪最高价 -->
      <div v-if="form.tpMode === 'pct' && form.tpTrailing" class="order-row">
        <span class="order-row__label">回落幅度</span>
        <div class="order-row__control">
          <el-input-number
            v-model="form.tpTrailingPct"
            :min="TRAINING_PULLBACK_PCT_RANGE.min"
            :max="TRAINING_PULLBACK_PCT_RANGE.max"
            :step="0.5"
            :disabled="disabled"
          />
          <span class="order-row__unit">%</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">止损</span>
        <div class="order-row__control">
          <el-select v-model="form.slMode" class="order-row__mode" :disabled="disabled">
            <el-option label="跌幅%" value="pct" />
            <el-option label="价格" value="price" />
          </el-select>
          <el-input-number
            v-if="form.slMode === 'pct'"
            v-model="form.slPct"
            :min="0"
            :max="100"
            :step="0.5"
            :disabled="disabled"
          />
          <el-input-number
            v-else
            v-model="form.slPrice"
            :min="0"
            :step="0.01"
            :precision="digits"
            :controls="false"
            :disabled="disabled"
          />
          <span class="order-row__unit">{{ form.slMode === 'pct' ? '%' : '元' }}</span>
        </div>
      </div>
      <p v-if="form.tpTrailing && form.tpMode === 'pct'" class="order-tip">
        开启回落卖出后：先达到止盈价 ¥{{ tpPricePreview }} 仅启动跟踪，从最高价回落 {{ form.tpTrailingPct }}% 时卖出。
      </p>
    </OrderFormSection>

    <OrderFormSection title="委托设置" hint="触发后按以下设置发起委托" tone="warning">
      <div class="order-row">
        <span class="order-row__label">委托价</span>
        <div class="order-row__control">
          <el-select v-model="form.orderPriceType" :disabled="disabled">
            <el-option v-for="opt in TRAINING_TP_ORDER_PRICE_TYPES" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </div>
      </div>
      <template v-if="form.orderPriceType === 'custom'">
        <div class="order-row">
          <span class="order-row__label">止盈委托价</span>
          <div class="order-row__control">
            <el-input-number v-model="form.tpOrderPrice" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
            <span class="order-row__unit">元</span>
          </div>
        </div>
        <div class="order-row">
          <span class="order-row__label">止损委托价</span>
          <div class="order-row__control">
            <el-input-number v-model="form.slOrderPrice" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
            <span class="order-row__unit">元</span>
          </div>
        </div>
      </template>
      <p class="order-tip">当委托价格超过有效价格申报范围时，委托将无法提交。</p>
      <div class="order-row">
        <span class="order-row__label">委托数量</span>
        <div class="order-row__control">
          <el-input-number v-model="form.qty" :min="100" :step="100" :disabled="disabled" />
          <span class="order-row__unit">股</span>
        </div>
      </div>
    </OrderFormSection>

    <ValidPeriodField v-model="form.validDays" :start-date="session.cursorDate" :end-date="session.endDate" :disabled="disabled" />

    <div class="order-advanced">
      <el-collapse>
        <el-collapse-item title="高级设置" name="advanced">
          <p class="order-tip">同日止盈与止损同时触发时，按先止损处理。一次性单创建时会预留对应可卖持仓。</p>
        </el-collapse-item>
      </el-collapse>
    </div>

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
import { TRAINING_PULLBACK_PCT_RANGE, TRAINING_TP_ORDER_PRICE_TYPES } from '@/constants/training'
import { priceDigitsOf, roundByDigits } from '@/utils/trainingGrid'
import type { CreateTrainingOrderDto, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingTpSlOrderForm' })

const props = defineProps<{
  session: TrainingSession
  price: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const digits = computed(() => priceDigitsOf(props.session.stockCode))

const form = reactive({
  basePrice: 0,
  tpMode: 'pct' as 'pct' | 'price',
  tpPct: 10,
  tpPrice: 0,
  slMode: 'pct' as 'pct' | 'price',
  slPct: 7,
  slPrice: 0,
  tpTrailing: false,
  /** 回落幅度：达到止盈线后从最高价回落到该百分比时卖出 */
  tpTrailingPct: 3,
  orderPriceType: 'trigger' as 'trigger' | 'custom',
  tpOrderPrice: 0,
  slOrderPrice: 0,
  qty: 100,
  validDays: 5,
})

/** 止盈价预览：与提交时的换算口径一致，供回落卖出提示展示 */
const tpPricePreview = computed(() => {
  const base = Number(form.basePrice)
  const pct = Number(form.tpPct)
  if (!(base > 0) || !(pct > 0)) return '—'
  return roundByDigits(base * (1 + pct / 100), digits.value).toFixed(digits.value)
})

function reset(): void {
  // 基准价默认取持仓成本；无持仓时用当前价
  const base = props.session.avgCost > 0 ? props.session.avgCost : Number(props.price) || 0
  form.basePrice = roundByDigits(base, digits.value)
  form.tpPrice = roundByDigits(base * 1.1, digits.value)
  form.slPrice = roundByDigits(base * 0.93, digits.value)
  form.tpOrderPrice = form.tpPrice
  form.slOrderPrice = form.slPrice
}

watch(() => [props.price, props.session.avgCost], reset, { immediate: true })

// 价格口径下不展示回落卖出开关，需同步关闭，避免隐藏状态仍按回落口径提交
watch(() => form.tpMode, (mode) => {
  if (mode !== 'pct') form.tpTrailing = false
})

function submit() {
  const base = Number(form.basePrice)
  if (!(base > 0)) return ElMessage.warning('基准价必须大于 0')

  const tpPrice = form.tpMode === 'price'
    ? Number(form.tpPrice)
    : (Number(form.tpPct) > 0 ? roundByDigits(base * (1 + Number(form.tpPct) / 100), digits.value) : 0)
  const slPrice = form.slMode === 'price'
    ? Number(form.slPrice)
    : (Number(form.slPct) > 0 ? roundByDigits(base * (1 - Number(form.slPct) / 100), digits.value) : 0)
  if (!(tpPrice > 0) && !(slPrice > 0)) return ElMessage.warning('止盈价与止损价需至少设置一个')
  if (form.tpTrailing) {
    if (!(Number(form.tpPct) > 0)) return ElMessage.warning('开启回落卖出时止盈涨幅必须大于 0')
    const trailingPct = Number(form.tpTrailingPct)
    if (trailingPct < TRAINING_PULLBACK_PCT_RANGE.min || trailingPct > TRAINING_PULLBACK_PCT_RANGE.max) {
      return ElMessage.warning(`回落幅度需在 ${TRAINING_PULLBACK_PCT_RANGE.min}–${TRAINING_PULLBACK_PCT_RANGE.max}% 之间`)
    }
  }
  if (form.orderPriceType === 'custom' && (!(form.tpOrderPrice > 0) || !(form.slOrderPrice > 0))) {
    return ElMessage.warning('自定义委托价时止盈与止损委托价都必须大于 0')
  }
  if (!(form.qty > 0) || form.qty % 100 !== 0) return ElMessage.warning('委托数量需为 100 股整数倍')

  emit('submit', {
    mode: 'tp_sl',
    qty: Number(form.qty),
    validDays: form.validDays,
    params: {
      basePrice: base,
      tpMode: form.tpMode,
      tpPct: form.tpMode === 'pct' ? Number(form.tpPct) : 0,
      tpPrice: form.tpMode === 'price' ? Number(form.tpPrice) : tpPrice,
      slMode: form.slMode,
      slPct: form.slMode === 'pct' ? Number(form.slPct) : 0,
      slPrice: form.slMode === 'price' ? Number(form.slPrice) : slPrice,
      tpTrailing: form.tpTrailing,
      tpTrailingPct: form.tpTrailing ? Number(form.tpTrailingPct) : 0,
      orderPriceType: form.orderPriceType,
      tpOrderPrice: form.orderPriceType === 'custom' ? Number(form.tpOrderPrice) : 0,
      slOrderPrice: form.orderPriceType === 'custom' ? Number(form.slOrderPrice) : 0,
    },
  })
}
</script>
