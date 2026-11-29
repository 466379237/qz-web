<!--
 * 手动交易面板：买入/卖出数量 + 25%/50%/100% 快捷键
 * 成交价固定为当前交易日收盘价（与服务端一致）
-->
<template>
  <div class="manual-trade">
    <div class="trade-row">
      <span class="trade-row__label">买入</span>
      <el-input-number v-model="buyQty" :min="0" :step="100" :controls="false" style="width: 110px" />
      <el-button size="small" @click="quick('buy', 0.25)">25%</el-button>
      <el-button size="small" @click="quick('buy', 0.5)">50%</el-button>
      <el-button size="small" @click="quick('buy', 1)">100%</el-button>
      <el-button size="small" type="danger" :disabled="disabled" @click="submit('buy')">买入</el-button>
    </div>
    <div class="trade-row">
      <span class="trade-row__label">卖出</span>
      <el-input-number v-model="sellQty" :min="0" :step="100" :controls="false" style="width: 110px" />
      <el-button size="small" @click="quick('sell', 0.25)">25%</el-button>
      <el-button size="small" @click="quick('sell', 0.5)">50%</el-button>
      <el-button size="small" @click="quick('sell', 1)">100%</el-button>
      <el-button size="small" type="success" :disabled="disabled" @click="submit('sell')">卖出</el-button>
    </div>
    <div class="trade-hint">
      按当日收盘价 ¥{{ close }} 成交（当前分时价 ¥{{ currentText }} 仅作决策参考）· 最多可买 {{ maxBuyQty }} 股 · 可卖 {{ maxSellable }} 股（占用 {{ session.reservedPosition }} 股）
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { priceDigitsOf } from '@/utils/trainingGrid'
import type { TrainingSession } from '@/types'

defineOptions({ name: 'TrainingManualTrade' })

const props = defineProps<{
  session: TrainingSession
  close: number
  /** 当前分时价：仅展示，手动交易仍以收盘价成交（一期口径） */
  currentPrice?: number
  disabled: boolean
}>()

const emit = defineEmits<{ trade: [side: 'buy' | 'sell', qty: number] }>()

const buyQty = ref<number | undefined>(undefined)
const sellQty = ref<number | undefined>(undefined)

const currentText = computed(() =>
  (Number(props.currentPrice) || 0).toFixed(priceDigitsOf(props.session.stockCode)),
)

const maxSellable = computed(() =>
  Math.max(0, props.session.availablePosition - props.session.reservedPosition),
)
const maxBuyQty = computed(() =>
  props.close > 0 ? Math.floor(props.session.cash / props.close / 100) * 100 : 0,
)

function quick(side: 'buy' | 'sell', ratio: number): void {
  const qty = side === 'buy'
    ? Math.floor((props.session.cash * ratio) / props.close / 100) * 100
    : Math.floor((maxSellable.value * ratio) / 100) * 100
  if (side === 'buy') buyQty.value = Math.max(0, qty)
  else sellQty.value = Math.max(0, qty)
}

function submit(side: 'buy' | 'sell'): void {
  const qty = Number(side === 'buy' ? buyQty.value : sellQty.value)
  if (!(qty > 0) || qty % 100 !== 0) {
    ElMessage.warning('委托数量必须是 100 股整数倍')
    return
  }
  if (side === 'sell' && qty > maxSellable.value) {
    ElMessage.warning(`可卖不足，当前可用 ${maxSellable.value} 股`)
    return
  }
  emit('trade', side, qty)
  if (side === 'buy') buyQty.value = undefined
  else sellQty.value = undefined
}
</script>

<style scoped>
.trade-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.trade-row__label {
  width: 36px;
  font-size: 12px;
  color: var(--text-secondary);
}
.trade-hint {
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 1.6;
}
</style>
