<template>
  <div v-if="quotePrice != null" class="dot-entry-quote">
    <div class="dot-entry-quote__price">
      <span class="num">{{ formatPrice(quotePrice, row.stockCode) }}</span>
      <span :class="['num', priceDirectionClass(direction)]">{{ formatChangePct(changePct) }}</span>
    </div>
    <div class="dot-entry-quote__meta">
      <span v-if="profitValue != null" :class="['num', profitClass(profitValue)]">
        {{ profitLabel }} {{ formatMoney(profitValue) }}
      </span>
      <span v-if="row.entryType === 'RECORD' && row.fetchIntervalSec != null">{{ row.fetchIntervalSec }}s/次</span>
      <el-tag v-if="!row.isGroup && row.divergence" size="small" :type="row.divergence === 'top' ? 'warning' : 'info'">
        {{ row.divergence === 'top' ? '顶背离' : '底背离' }}
      </el-tag>
      <span v-if="quoteTime" class="dot-entry-quote__sub">{{ quoteTime.slice(11, 16) }} 更新</span>
    </div>
    <div v-if="row.isGroup" class="dot-entry-quote__sub">{{ row.childCount }} 笔 · 代表最近一笔</div>
  </div>
  <!-- 行情缺失/过期显示「-」，title 说明 stale / 非交易时段 / 取数失败 -->
  <span v-else class="num" :title="reasonTitle">-</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatMoney, formatPrice } from '@/utils/format'
import { formatChangePct, priceDirectionClass, quoteReasonText } from '@/utils/doTEntryDisplay'
import type { DoTEntry } from '@/types/doT'

/**
 * 实时价列：父行用后端聚合的 quote（同股同源），子行用自身行情字段；
 * 父行浮盈为子行合计，避免「只看代表笔」造成误读。
 */
const props = defineProps<{ row: DoTEntry }>()

const quotePrice = computed(() => (
  props.row.isGroup ? (props.row.quote?.currentPrice ?? null) : props.row.currentPrice
))
const changePct = computed(() => (
  props.row.isGroup ? (props.row.quote?.changePct ?? null) : props.row.changePct
))
const direction = computed(() => (
  props.row.isGroup ? (props.row.quote?.priceDirection ?? null) : props.row.priceDirection
))
const quoteTime = computed(() => (
  props.row.isGroup ? (props.row.quote?.quoteTime ?? null) : props.row.quoteTime
))
const profitValue = computed(() => (props.row.entryType === 'RECORD' ? props.row.floatProfit : null))
const profitLabel = computed(() => (props.row.isGroup ? '浮盈合计' : '浮盈'))
const reasonTitle = computed(() => quoteReasonText(props.row))

/** A股口诀红涨绿跌：浮盈为正用涨色，浮亏为负用跌色 */
function profitClass(value: number): string {
  if (value > 0) return 'dot-entry-quote__profit--rise'
  if (value < 0) return 'dot-entry-quote__profit--fall'
  return ''
}
</script>

<style scoped>
.dot-entry-quote__price {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.dot-entry-quote__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 2px;
  font-size: 12px;
}

.dot-entry-quote__sub {
  font-size: 12px;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}

.dot-entry-quote__profit--rise {
  color: var(--rise);
}

.dot-entry-quote__profit--fall {
  color: var(--fall);
}

.dot-entry-quote__dir--rise {
  color: var(--rise);
}

.dot-entry-quote__dir--fall {
  color: var(--fall);
}
</style>
