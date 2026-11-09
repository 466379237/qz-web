<!--
 * 通用实时行情单元格：关注股票页「关注 / 监听」两类行共用
 * 展示口径与日内做T页 DoTEntryQuoteCell 一致：现价 + 涨跌幅（红涨绿跌）+ 背离 + 更新时间；
 * 无行情时显示「-」+ 原因短标签，title 给完整原因（非交易时段 / 行情已过期 / 取数失败）。
-->
<template>
  <div v-if="currentPrice != null" class="stock-quote">
    <div class="stock-quote__price">
      <span class="num">{{ formatPrice(currentPrice, stockCode) }}</span>
      <span :class="['num', priceDirectionClass(priceDirection)]">{{ formatChangePct(changePct) }}</span>
    </div>
    <div class="stock-quote__meta">
      <el-tag v-if="divergence" size="small" :type="divergence === 'top' ? 'warning' : 'info'">
        {{ divergence === 'top' ? '顶背离' : '底背离' }}
      </el-tag>
      <span v-if="quoteTime" class="stock-quote__sub">{{ quoteTime.slice(11, 16) }} 更新</span>
    </div>
  </div>
  <span v-else class="stock-quote__empty" :title="reasonTitle">
    <span class="num">-</span>
    <span v-if="reasonShort" class="stock-quote__reason">{{ reasonShort }}</span>
  </span>
</template>

<script setup lang="ts">
defineOptions({ name: 'StockQuoteCell' })

import { computed } from 'vue'
import { formatPrice } from '@/utils/format'
import { formatChangePct, priceDirectionClass } from '@/utils/doTEntryDisplay'
import { DOT_QUOTE_REASON_SHORT, DOT_QUOTE_REASON_TEXT } from '@/constants/doT'
import type { DoTQuoteReason } from '@/types/doT'
import type { StockQuoteSnapshot } from '@/types'

const props = withDefaults(defineProps<{
  stockCode: string
  quote?: StockQuoteSnapshot | null
}>(), { quote: null })

const currentPrice = computed(() => props.quote?.currentPrice ?? null)
const changePct = computed(() => props.quote?.changePct ?? null)
const priceDirection = computed(() => props.quote?.priceDirection ?? null)
const divergence = computed(() => props.quote?.divergence ?? null)
const quoteTime = computed(() => props.quote?.quoteTime ?? null)

/** 后端行情不可用原因；未回填/不适用时不显示原因标签（避免出现「已完成/已结束」误导） */
const reason = computed<DoTQuoteReason>(() => (props.quote?.quoteReason ?? 'not_applicable') as DoTQuoteReason)
const reasonShort = computed(() => {
  if (reason.value === 'ok' || reason.value === 'not_applicable') return ''
  return DOT_QUOTE_REASON_SHORT[reason.value] || DOT_QUOTE_REASON_SHORT.failed
})
const reasonTitle = computed(() => {
  if (reason.value === 'ok' || reason.value === 'not_applicable') return ''
  return DOT_QUOTE_REASON_TEXT[reason.value] || DOT_QUOTE_REASON_TEXT.failed
})
</script>

<style scoped>
.stock-quote__price {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.stock-quote__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 2px;
  font-size: 12px;
}

.stock-quote__sub {
  font-size: 12px;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}

.stock-quote__empty {
  display: inline-flex;
  flex-direction: column;
  line-height: 1.4;
}

.stock-quote__reason {
  font-size: 11px;
  color: var(--text-tertiary);
  white-space: nowrap;
}

/* 涨跌方向色（A 股红涨绿跌），与做T页保持同一套变量 */
.stock-quote__price .dot-entry-quote__dir--rise {
  color: var(--rise);
}

.stock-quote__price .dot-entry-quote__dir--fall {
  color: var(--fall);
}
</style>
