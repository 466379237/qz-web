<!--
 * 05 上涨卖出表单（保留的自有模式）
 * 触发条件：触发方式（指定目标价/较成本上涨）+ 判定基准
 * 委托设置：卖出数量
-->
<template>
  <div class="order-form">
    <OrderFormSection title="触发条件" hint="达到条件后触发委托" tone="info">
      <div class="order-row">
        <span class="order-row__label">触发方式</span>
        <div class="order-row__control">
          <el-select v-model="form.riseType" :disabled="disabled">
            <el-option label="指定目标价" value="price" />
            <el-option label="较成本上涨" value="gain" />
          </el-select>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">判定基准</span>
        <div class="order-row__control">
          <el-select v-model="form.basis" :disabled="disabled">
            <el-option label="最高价触及" value="high" />
            <el-option label="收盘确认" value="close" />
          </el-select>
        </div>
      </div>
      <div class="order-row">
        <span class="order-row__label">{{ form.riseType === 'price' ? '目标价' : '涨幅' }}</span>
        <div class="order-row__control">
          <el-input-number
            v-if="form.riseType === 'price'"
            v-model="form.targetPrice"
            :min="0"
            :step="0.01"
            :precision="digits"
            :controls="false"
            :disabled="disabled"
          />
          <el-input-number v-else v-model="form.gainPct" :min="0.1" :step="0.5" :disabled="disabled" />
          <span class="order-row__unit">{{ form.riseType === 'price' ? '元' : '%' }}</span>
        </div>
      </div>
    </OrderFormSection>

    <OrderFormSection title="委托设置" hint="触发后按以下设置发起委托" tone="warning">
      <div class="order-row">
        <span class="order-row__label">卖出数量</span>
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
import { priceDigitsOf, roundByDigits } from '@/utils/trainingGrid'
import type { CreateTrainingOrderDto, TrainingSession } from '@/types'

defineOptions({ name: 'TrainingRiseSellOrderForm' })

const props = defineProps<{
  session: TrainingSession
  price: number
  disabled: boolean
}>()

const emit = defineEmits<{ submit: [dto: CreateTrainingOrderDto] }>()

const digits = computed(() => priceDigitsOf(props.session.stockCode))

const form = reactive({
  riseType: 'price' as 'price' | 'gain',
  basis: 'high' as 'high' | 'close',
  targetPrice: 0,
  gainPct: 8,
  qty: 100,
  repeatPolicy: 'once' as 'once' | 'repeat',
  maxFills: 3,
  validDays: 5,
})

function reset(): void {
  const price = Number(props.price) || 0
  form.targetPrice = roundByDigits(price * 1.05, digits.value)
}

watch(() => props.price, reset, { immediate: true })

function submit() {
  if (!(form.qty > 0) || form.qty % 100 !== 0) return ElMessage.warning('卖出数量需为 100 股整数倍')
  if (form.riseType === 'price' && !(Number(form.targetPrice) > 0)) {
    return ElMessage.warning('目标价必须大于 0')
  }
  if (form.riseType === 'gain' && !(Number(form.gainPct) > 0)) {
    return ElMessage.warning('涨幅比例必须大于 0')
  }

  emit('submit', {
    mode: 'rise_sell',
    qty: Number(form.qty),
    validDays: form.validDays,
    repeatPolicy: form.repeatPolicy,
    maxFills: form.maxFills,
    params: {
      riseType: form.riseType,
      basis: form.basis,
      targetPrice: Number(form.targetPrice),
      gainPct: Number(form.gainPct),
    },
  })
}
</script>
