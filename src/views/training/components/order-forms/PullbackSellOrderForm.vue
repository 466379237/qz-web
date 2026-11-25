<!--
 * 03 回落卖出表单（东方财富回落卖出单字段口径）
 * 触发条件：监控价≥ / 累计回落
 * 委托设置：委托价（触发价/收盘价）/ 委托数量
-->
<template>
  <div class="order-form">
    <OrderFormSection title="触发条件" hint="达到条件后触发委托" tone="info">
      <div class="order-row">
        <span class="order-row__label">监控价≥</span>
        <div class="order-row__control">
          <el-input-number v-model="form.monitorPrice" :min="0" :step="0.01" :precision="digits" :controls="false" :disabled="disabled" />
          <span class="order-row__unit">元</span>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">累计回落</span>
        <div class="order-row__control">
          <el-input-number
            v-model="form.pullbackPct"
            :min="TRAINING_PULLBACK_PCT_RANGE.min"
            :max="TRAINING_PULLBACK_PCT_RANGE.max"
            :step="0.5"
            :disabled="disabled"
          />
          <span class="order-row__unit">%</span>
        </div>
      </div>
      <p class="order-tip">最高价达到监控价后开始跟踪最高价，从最高点累计回落达该幅度时卖出。</p>
    </OrderFormSection>

    <OrderFormSection title="委托设置" hint="触发后按以下设置发起委托" tone="warning">
      <div class="order-row">
        <span class="order-row__label">委托价</span>
        <div class="order-row__control">
          <el-select v-model="form.priceMode" :disabled="disabled">
            <el-option v-for="opt in TRAINING_ORDER_PRICE_TYPES" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </div>
      </div>
      <p class="order-tip">当无法取得对应报价时，将以即时现价报单。</p>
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
          <div class="order-row">
            <span class="order-row__label">触发次数</span>
            <div class="order-row__control">
              <el-select v-model="form.repeatPolicy" :disabled="disabled">
                <el-option label="仅触发一次" value="once" />
                <el-option label="重复触发" value="repeat" />
              </el-select>
            </div>
          </div>
          <div class="order-row">
            <span class="order-row__label">最多成交次数</span>
            <div class="order-row__control">
              <el-input-number v-model="form.maxFills" :min="1" :max="50" :disabled="disabled || form.repeatPolicy !== 'repeat'" />
            </div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <div class="order-advanced">
      <el-collapse>
        <el-collapse-item title="规则说明" name="help">
          <p v-for="item in TRAINING_PULLBACK_HELP" :key="item.title" class="order-help__item">
            <strong>{{ item.title }}：</strong>{{ item.text }}
          </p>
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
import {
  TRAINING_ORDER_PRICE_TYPES,
  TRAINING_PULLBACK_HELP,
  TRAINING_PULLBACK_PCT_RANGE,
} from '@/constants/training'
import { priceDigitsOf, roundByDigits } from '@/utils/trainingGrid'
import type { CreateTrainingOrderDto, TrainingOrderPriceType, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingPullbackSellOrderForm' })

const props = defineProps<{
  session: TrainingSession
  price: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const digits = computed(() => priceDigitsOf(props.session.stockCode))

const form = reactive({
  monitorPrice: 0,
  pullbackPct: 3,
  priceMode: 'trigger' as TrainingOrderPriceType,
  qty: 100,
  repeatPolicy: 'once' as 'once' | 'repeat',
  maxFills: 3,
  validDays: 5,
})

function reset(): void {
  const price = Number(props.price) || 0
  form.monitorPrice = roundByDigits(price * 1.05, digits.value)
}

watch(() => props.price, reset, { immediate: true })

function submit() {
  const monitorPrice = Number(form.monitorPrice)
  const pullbackPct = Number(form.pullbackPct)
  if (!(monitorPrice > 0)) return ElMessage.warning('监控价必须大于 0')
  if (pullbackPct < TRAINING_PULLBACK_PCT_RANGE.min || pullbackPct > TRAINING_PULLBACK_PCT_RANGE.max) {
    return ElMessage.warning(`回落幅度需在 ${TRAINING_PULLBACK_PCT_RANGE.min}–${TRAINING_PULLBACK_PCT_RANGE.max}% 之间`)
  }
  if (!(form.qty > 0) || form.qty % 100 !== 0) return ElMessage.warning('委托数量需为 100 股整数倍')

  emit('submit', {
    mode: 'pullback_sell',
    qty: Number(form.qty),
    validDays: form.validDays,
    repeatPolicy: form.repeatPolicy,
    maxFills: form.maxFills,
    params: { monitorPrice, pullbackPct, priceMode: form.priceMode },
  })
}
</script>
