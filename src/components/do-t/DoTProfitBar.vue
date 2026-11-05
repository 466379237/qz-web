<!--
 * 做T 收益/状态条
 * 数值全部来自后端（不二次取整）；现价/浮盈由宿主传入列表行情快照，
 * 缺失时按 reason 标注（非交易时段/行情已过期/取数失败），不统一写成「-」。
-->
<template>
  <div v-if="record" class="dot-profit">
    <div class="dot-profit__head">
      <el-tag size="small" :type="directionMeta.tagType">{{ directionMeta.shortLabel }}</el-tag>
      <span class="dot-profit__stock">{{ record.stockName }} {{ record.stockCode }}</span>
      <el-tag size="small" :type="dotStatusTagType(record.status)">{{ dotStatusLabel(record.status, record.direction) }}</el-tag>
      <span class="dot-profit__time">{{ record.openTime?.slice(0, 10) || '-' }}</span>
    </div>

    <div class="dot-profit__grid">
      <div class="dot-profit__item">
        <span class="label">{{ directionMeta.openSideLabel }}</span>
        <span class="value">{{ formatPrice(record.openPrice, record.stockCode) }} × {{ record.openQty }} 股</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">首腿费用</span>
        <span class="value">{{ formatMoney(record.openFee?.total ?? 0) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">不亏{{ directionMeta.closeSideLabel }}价</span>
        <span class="value value--anchor">{{ formatPrice(record.breakevenClosePrice, record.stockCode) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">目标{{ directionMeta.closeSideLabel }}价</span>
        <span class="value value--anchor">{{ formatPrice(record.targetClosePrice, record.stockCode) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">目标金额</span>
        <span class="value">{{ formatMoney(record.targetAmount ?? 0) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">已回补</span>
        <span class="value">{{ record.closeQty }} / {{ record.openQty }} 股</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">本轮净收益</span>
        <span class="value" :class="profitClass(record.realizedProfit)">
          {{ record.realizedProfit == null ? '-' : formatMoney(record.realizedProfit) }}
        </span>
      </div>
      <div class="dot-profit__item">
        <span class="label">摊薄成本</span>
        <span class="value">{{ record.costDilution == null ? '-' : `${record.costDilution.toFixed(4)} 元/股` }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">净收益率</span>
        <span class="value">{{ formatProfitRate(record.realizedProfitRate) }}</span>
      </div>
      <div class="dot-profit__item">
        <span class="label">现价 / 浮盈</span>
        <span
          v-if="quote?.currentPrice != null"
          class="value"
          :class="profitClass(quote.floatProfit ?? 0)"
        >
          {{ formatPrice(quote.currentPrice, record.stockCode) }}
          / {{ quote.floatProfit == null ? '-' : formatMoney(quote.floatProfit) }}
        </span>
        <span v-else class="value value--pending" :title="quoteMissingTitle">
          - / -<span v-if="quoteMissingShort">（{{ quoteMissingShort }}）</span>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'DoTProfitBar' })

import { computed } from 'vue'
import { DOT_DIRECTION_META, DOT_QUOTE_REASON_SHORT, DOT_QUOTE_REASON_TEXT, dotStatusLabel, dotStatusTagType } from '@/constants/doT'
import { formatMoney, formatPrice } from '@/utils/format'
import { formatProfitRate, profitClass } from '@/utils/doT'
import type { DoTDetailQuote, DoTRecord } from '@/types/doT'

const props = withDefaults(defineProps<{
  record?: DoTRecord | null
  /** 列表行情快照；详情接口本身不取价，所以由宿主传入 */
  quote?: DoTDetailQuote | null
}>(), { record: null, quote: null })

const directionMeta = computed(() => DOT_DIRECTION_META[props.record?.direction ?? 'SELL_FIRST'])
const quoteMissingShort = computed(() => {
  if (!props.quote) return ''
  return DOT_QUOTE_REASON_SHORT[props.quote.reason] || DOT_QUOTE_REASON_SHORT.failed
})
const quoteMissingTitle = computed(() => {
  if (!props.quote) return '未获取到列表行情快照'
  return DOT_QUOTE_REASON_TEXT[props.quote.reason] || DOT_QUOTE_REASON_TEXT.failed
})
</script>
